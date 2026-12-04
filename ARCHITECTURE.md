# Daily Brief — Architektura projektu

## 1. Cel aplikacji
**Daily Brief** to odizolowana aplikacja webowa prezentująca codzienne, zwięzłe podsumowania najważniejszych wiadomości po polsku. System automatycznie zbiera materiały ze zdefiniowanych źródeł (kanały RSS i YouTube), łączy powtarzające się wątki za pomocą modelu Gemini zgodnie z regułami redakcyjnymi, zapisuje gotowy raport w Supabase i serwuje go przez lekki frontend Next.js wdrożony na Vercel.

---

## 2. Struktura katalogów

```text
.
├── config/
│   ├── sources.json               # Źródło prawdy: lista źródeł RSS i YouTube (walidowana przez Zod)
│   └── editorial-rules.md         # Wytyczne redakcyjne dla promptu AI (kategorie, ton, limity)
├── scripts/
│   └── generate-digest.ts         # Skrypt wsadowy (planowany): pobieranie źródeł -> Gemini -> Supabase
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql # Migracje SQL (schemat tabel, indeksy, polityki RLS)
├── src/
│   └── app/                       # Next.js App Router (strony, layout, komponenty UI)
├── .env.example                   # Szablon zmiennych środowiskowych (bez sekretów)
├── ARCHITECTURE.md                # Dokument referencyjny architektury (ten plik)
└── package.json
```

---

## 3. Przepływ danych

```text
[GitHub Actions (cron dzienny)]
        │
        ▼
[scripts/generate-digest.ts]
  ├── czyta config/sources.json (walidacja Zod)
  ├── czyta config/editorial-rules.md
  ├── pobiera wpisy z RSS (rss-parser) i kanałów YouTube (RSS/transkrypcje)
  ├── wywołuje Gemini API (@google/genai) — deduplikacja, synteza, priorytety 1-5
  └── zapisuje wynik w Supabase używając SUPABASE_SERVICE_ROLE_KEY
        │
        ▼
[Supabase PostgreSQL (digests + digest_items)]
  └── RLS: publiczny SELECT (anon/authenticated), zapis wyłącznie service_role
        │
        ▼
[Frontend Next.js (App Router) na Vercel]
  └── czyta gotowe podsumowania przez NEXT_PUBLIC_SUPABASE_ANON_KEY
```

---

## 4. Schemat bazy danych (Supabase / PostgreSQL)

Definicja znajduje się w `supabase/migrations/001_initial_schema.sql`.

### Tabela `public.digests`
Przechowuje jedno wydanie dzienne.
| Kolumna | Typ | Opis |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Identyfikator wydania (`gen_random_uuid()`) |
| `digest_date` | `date` (UNIQUE) | Data wydania (`YYYY-MM-DD`) |
| `summary_intro` | `text` | Krótki wstęp podsumowujący dzień |
| `items_count` | `integer` | Liczba wygenerowanych kart |
| `sources_processed` | `integer` | Liczba przetworzonych źródeł |
| `model_used` | `text` | Nazwa użytego modelu AI (np. `gemini-2.5-flash`) |
| `created_at` | `timestamptz` | Czas utworzenia rekordu |

### Tabela `public.digest_items`
Przechowuje poszczególne karty wiadomości powiązane z wydaniem.
| Kolumna | Typ | Opis |
| :--- | :--- | :--- |
| `id` | `uuid` (PK) | Identyfikator karty |
| `digest_id` | `uuid` (FK) | Relacja do `digests.id` (`ON DELETE CASCADE`) |
| `category` | `text` | Kategoria (`Polska`, `Świat i Geopolityka`, `Technologia i AI`, `Gospodarka`, `F1`, `Rozrywka`) |
| `title` | `text` | Faktograficzny tytuł bez clickbaitu |
| `lead` | `text` | 1–2 zdania wprowadzenia |
| `key_points` | `jsonb` | Tablica 3–4 krótkich punktów kluczowych (`string[]`) |
| `priority` | `integer` | Priorytet `1–5` (gdzie `5` = najważniejsze) |
| `sources` | `jsonb` | Tablica obiektów `{ title, url, source_name, type }` |
| `created_at` | `timestamptz` | Czas utworzenia karty |

### Indeksy i bezpieczeństwo (RLS)
- Indeksy: `digests(digest_date DESC)` oraz `digest_items(digest_id, priority DESC)`.
- **Row Level Security (RLS):** włączone na obu tabelach:
  - `SELECT`: dozwolony publicznie dla ról `anon` i `authenticated`.
  - `INSERT` / `UPDATE` / `DELETE`: wyłącznie dla `service_role`.

---

## 5. Konwencje kodu i bezpieczeństwo
- **Stack:** Next.js (App Router), TypeScript (`strict`), Tailwind CSS, `lucide-react`.
- **Skrypty backendowe:** uruchamiane przez `tsx` (np. `npx tsx scripts/generate-digest.ts`), konfiguracja środowiska przez `dotenv`.
- **Walidacja danych:** wszystkie dane wejściowe (`config/sources.json`) oraz odpowiedzi JSON z modelu AI walidowane za pomocą `zod` przed zapisem do bazy.
- **Konfiguracja poza kodem:** lista źródeł i wytyczne redakcyjne żyją wyłącznie w `config/` — zmiana źródeł lub zasad nie wymaga modyfikacji logiki aplikacji.
- **Izolacja sekretów:**
  - `SUPABASE_SERVICE_ROLE_KEY` i `GEMINI_API_KEY` nigdy nie mogą trafić do kodu klienckiego ani mieć prefiksu `NEXT_PUBLIC_`.
  - Plik `.env.local` jest wykluczony z kontroli wersji (`.gitignore`); w repozytorium utrzymujemy wyłącznie `.env.example`.
- **Izolacja projektu:** aplikacja korzysta z dedykowanego repozytorium GitHub (`daily-brief`), dedykowanej bazy Supabase oraz dedykowanego projektu Vercel.
