# YouTube Video Summaries — Architektura projektu

## 1. Cel aplikacji
Aplikacja służy do automatycznego tworzenia głębokich, merytorycznych skrótów pojedynczych filmów z wybranych kanałów YouTube w języku polskim. Każdy nowy film jest analizowany osobno (`1 film = 1 wywołanie Gemini`), bez spłycania treści i bez utraty konkretów. System zapisuje gotowe podsumowania w Supabase, a lekki frontend PWA na Vercel udostępnia je w modelu skrzynki odbiorczej (**Do przeczytania** / **Zapisane** / **Przeczytane**), pomagając szybko zdecydować, kiedy sam skrót w pełni wystarcza, a kiedy warto obejrzeć oryginalny materiał.

---

## 2. Struktura katalogów

```text
.
├── config/
│   ├── channels.json                              # Lista śledzonych kanałów YouTube (walidowana przez Zod)
│   └── summary-rules.md                           # Wytyczne dla modelu AI streszczającego pojedynczy film
├── scripts/
│   ├── summarize-videos.ts                        # Główny skrypt wsadowy (CLI: --limit=N, --hours=H)
│   └── lib/
│       ├── config.ts                              # Wczytywanie .env, config/channels.json, config/summary-rules.md i flag CLI
│       ├── types.ts                               # Schematy Zod, typy TS i JSON Schema dla Structured Output
│       ├── text-utils.ts                          # Normalizacja tekstu, obsługa encji, timeouty HTTP, współbieżność
│       ├── youtube-fetcher.ts                     # Pobieranie feedów Atom/RSS YouTube, filtrowanie Shorts i pobieranie napisów
│       ├── gemini-summarizer.ts                   # Wywołanie Gemini API (@google/genai) z kaskadą fallback modeli
│       └── supabase-writer.ts                     # Sprawdzanie istniejących youtube_video_id oraz zapis do video_summaries
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql                 # Historyczna migracja początkowa
│       └── 002_pivot_to_video_summaries.sql       # Docelowy schemat tabeli video_summaries, indeksy, RLS i uprawnienia kolumnowe
├── src/
│   └── app/                                       # Frontend Next.js (App Router / PWA na Vercel)
├── .env.example                                   # Szablon zmiennych środowiskowych (bez sekretów)
├── ARCHITECTURE.md                                # Dokument referencyjny architektury (ten plik)
└── package.json
```

---

## 3. Przepływ danych

```text
[GitHub Actions (cron)]
        │
        ▼
[scripts/summarize-videos.ts (--limit=20 --hours=48)]
  ├── 1. Wczytuje aktywne kanały z config/channels.json (walidacja Zod)
  │      oraz instrukcję z config/summary-rules.md
  ├── 2. Pobiera feedy YouTube: https://www.youtube.com/feeds/videos.xml?channel_id=...
  │      • pomija Shorts (linki zawierające /shorts/ oraz tagi #shorts)
  │      • odrzuca filmy starsze niż okno czasowe (--hours, domyślnie 48h)
  ├── 3. Jednym zapytaniem do Supabase sprawdza, które youtube_video_id
  │      już istnieją w tabeli video_summaries, i filtruje wyłącznie brakujące
  │      (kolejkowane w trybie round-robin po kanałach)
  └── 4. Dla każdego nowego filmu osobno (osobny blok try/catch, limit --limit):
         ├── pobiera napisy / transkrypcję PL lub EN (limit bezpieczeństwa ~45 000 znaków);
         │   w razie braku napisów (np. blokada IP GitHub Actions) przekazuje bezpośredni
         │   link YouTube do Gemini (transcript_source='youtube_video', limit długości <= 90 min);
         │   filmy bez napisów powyżej limitu lub trwające live'y są pomijane bez zapisu
         ├── wywołuje Gemini API (@google/genai, kaskada fallback modeli + Structured Output + Zod)
         ├── natychmiast zapisuje wynik tego jednego filmu do public.video_summaries
         │   (błąd na kolejnym filmie nie cofa już zapisanych rekordów)
         └── odczekuje krótką pauzę (2–3 s) przed kolejnym filmem dla limitów RPM
        │
        ▼
[Supabase PostgreSQL (public.video_summaries)]
  ├── SELECT: dostępny dla anon i authenticated (RLS)
  ├── UPDATE (wyłącznie kolumny is_read, is_saved): dostępny dla anon i authenticated
  └── INSERT / pełny UPDATE / DELETE: wyłącznie service_role
        │
        ▼
[Frontend PWA Next.js na Vercel]
  └── Inbox: Do przeczytania / Zapisane / Przeczytane
      (korzysta wyłącznie z NEXT_PUBLIC_SUPABASE_ANON_KEY)
```

---

## 4. Schemat bazy danych (Supabase / PostgreSQL)

Aktualna definicja znajduje się w `supabase/migrations/002_pivot_to_video_summaries.sql` oraz `supabase/migrations/003_add_youtube_video_source.sql`.

### Tabela `public.video_summaries`
Przechowuje dokładnie jeden rekord na przetworzony film YouTube (`youtube_video_id UNIQUE`).

| Kolumna | Typ | Ograniczenia / domyślna | Opis |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Identyfikator rekordu |
| `youtube_video_id` | `text` | `UNIQUE NOT NULL` | Unikalny identyfikator filmu YouTube (np. `dQw4w9WgXcQ`) |
| `channel_id` | `text` | `NOT NULL` | Identyfikator kanału YouTube (`UC...`) |
| `channel_name` | `text` | `NOT NULL` | Nazwa kanału z `config/channels.json` |
| `category` | `text` | `NOT NULL` | Kategoria tematyczna kanału |
| `title` | `text` | `NOT NULL` | Tytuł filmu z YouTube |
| `thumbnail_url` | `text` | nullable | Adres miniatury filmu |
| `video_url` | `text` | `NOT NULL` | Kanoniczny link `https://www.youtube.com/watch?v=...` |
| `published_at` | `timestamptz` | `NOT NULL` | Data publikacji filmu |
| `tldr` | `text` | `NOT NULL` | Zwięzłe sedno filmu (2–3 zdania) |
| `key_takeaways` | `jsonb` | `NOT NULL` (tablica JSON) | Tablica 4–7 konkretnych głównych tez i wniosków |
| `notable_facts` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb` (tablica JSON) | Tablica twardych liczb, faktów, nazwisk, źródeł lub narzędzi z filmu |
| `worth_watching` | `text` | `NOT NULL CHECK IN ('summary_enough', 'worth_watching', 'must_watch')` | Uczciwa rekomendacja, czy skrót wystarcza, czy warto obejrzeć oryginał |
| `worth_watching_reason` | `text` | `NOT NULL` | 1 zdanie konkretnego uzasadnienia oceny |
| `transcript_source` | `text` | `NOT NULL CHECK IN ('transcript', 'youtube_video', 'description_fallback')` | Źródło treści wejściowej (`transcript` z napisów lub `youtube_video` z bezpośredniej analizy wideo) |
| `model_used` | `text` | nullable | Nazwa modelu Gemini użytego do wygenerowania skrótu |
| `is_read` | `boolean` | `NOT NULL DEFAULT false` | Flaga przeczytania w inboxie |
| `is_saved` | `boolean` | `NOT NULL DEFAULT false` | Flaga zapisania („na później” / zakładki) |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Czas zapisania skrótu w bazie |

### Indeksy
- `idx_video_summaries_published_at_desc` na `(published_at DESC)` — szybkie sortowanie strumienia od najnowszych filmów.
- `idx_video_summaries_is_read_published_at_desc` na `(is_read, published_at DESC)` — wydajne widoki *Do przeczytania* i *Przeczytane*.
- `idx_video_summaries_is_saved_published_at_desc` na `(is_saved, published_at DESC)` — wydajny widok *Zapisane*.

### Bezpieczeństwo (RLS + uprawnienia kolumnowe)
Na tabeli `public.video_summaries` włączony jest **Row Level Security (RLS)** połączony z zawężeniem uprawnień PostgreSQL:
- **Odczyt (`SELECT`):** dozwolony dla ról `anon` i `authenticated`.
- **Oznaczanie stanu z frontendu (`UPDATE`):** rolom `anon` i `authenticated` odebrano ogólne uprawnienie `UPDATE` na tabeli i nadano wyłącznie uprawnienie kolumnowe `GRANT UPDATE (is_read, is_saved) ON public.video_summaries TO anon, authenticated;` wraz z polityką RLS dla `UPDATE`. Frontend może więc odhaczać filmy jako przeczytane lub zapisane przez `NEXT_PUBLIC_SUPABASE_ANON_KEY`, bez możliwości modyfikacji treści skrótów i bez wystawiania `SUPABASE_SERVICE_ROLE_KEY`.
- **Pełny zapis (`INSERT` / `UPDATE` / `DELETE`):** zastrzeżony wyłącznie dla `service_role` (używanego lokalnie przez `scripts/summarize-videos.ts` oraz w GitHub Actions).

---

## 5. Konwencje kodu i bezpieczeństwo
- **Stack:** Next.js (App Router), TypeScript (`strict`), Tailwind CSS, `lucide-react`, `@google/genai`, `@supabase/supabase-js`, `zod`.
- **Uruchamianie pipeline'u:** `npm run summarize:run` (domyślnie `--limit=20 --hours=48`) lub z własnymi parametrami, np. `npm run summarize:run -- --limit=3 --hours=72`.
- **Odporność na błędy i limity API:**
  - Każdy film przetwarzany jest w osobnym `try/catch` i zapisywany natychmiast po wygenerowaniu skrótu.
  - Kaskada modeli Gemini (`gemini-4-hydrogen` → `gemini-3.8-flash` → `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite`) chroni przed przejściowymi błędami limitów lub dostępności.
  - Między kolejnymi filmami wykonywana jest pauza 2–3 s, aby bezpiecznie mieścić się w limitach RPM.
- **Walidacja danych:** konfiguracja `config/channels.json`, zmienne środowiskowe oraz każda odpowiedź JSON z Gemini są walidowane przez `zod` przed zapisem do bazy.
- **Konfiguracja poza kodem:** lista kanałów (`config/channels.json`) oraz reguły streszczania (`config/summary-rules.md`) żyją wyłącznie w `config/` — dodanie kanału lub dopracowanie promptu nie wymaga zmian w kodzie.
- **Izolacja sekretów:**
  - `SUPABASE_SERVICE_ROLE_KEY` i `GEMINI_API_KEY` nigdy nie mogą trafić do kodu klienckiego ani mieć prefiksu `NEXT_PUBLIC_`.
  - Plik `.env.local` jest wykluczony z kontroli wersji (`.gitignore`); w repozytorium utrzymujemy wyłącznie `.env.example`.
- **Izolacja projektu:** aplikacja korzysta z dedykowanego repozytorium GitHub, dedykowanej bazy Supabase oraz dedykowanego projektu Vercel.
