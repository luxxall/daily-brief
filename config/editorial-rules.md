# Wytyczne redakcyjne — Daily Brief

Niniejszy dokument definiuje twarde zasady redakcyjne przekazywane modelowi AI podczas generowania dziennego podsumowania wiadomości (`scripts/generate-digest.ts`).

---

## 1. Język i styl
- **Język:** wyłącznie poprawny, zwięzły i naturalny **język polski** (nawet jeśli materiał źródłowy jest w języku angielskim).
- **Ton:** rzeczowy, neutralny, analityczny, pozbawiony emocjonalnych przymiotników i komentarzy publicystycznych.
- **Twardy zakaz clickbaitu:**
  - Zabronione są tytuły w formie pytań retorycznych („Czy to koniec...?”), sztucznego napięcia („Nie uwierzysz...”, „Szokujące wieści...”, „PILNE!”) oraz niedopowiedzeń („Zrobił to. Reakcja zaskakuje”).
  - Tytuł musi wprost podawać najważniejszy fakt lub decyzję (kto, co zrobił, jaki jest konkretny skutek).

---

## 2. Kategorie
Każda karta musi zostać przypisana do **dokładnie jednej** z poniższych 6 kategorii (pisownia musi być identyczna):
1. `Polska` — polityka krajowa, prawo, instytucje, ważne wydarzenia społeczne.
2. `Świat i Geopolityka` — dyplomacja, konflikty, decyzje międzynarodowe, wybory zagraniczne.
3. `Technologia i AI` — sztuczna inteligencja, oprogramowanie, sprzęt, cyberbezpieczeństwo, big tech.
4. `Gospodarka` — rynki finansowe, inflacja, stopy procentowe, biznes, energetyka, makroekonomia.
5. `F1` — Formuła 1: wyścigi, kwalifikacje, transfery, regulaminy, rozwój bolidów.
6. `Rozrywka` — kino, seriale, gry, muzyka, kultura masowa (wyłącznie istotne premiery i wydarzenia, bez plotek).

---

## 3. Deduplikacja i łączenie tematów
- **Obowiązkowe łączenie powtarzających się tematów:** jeśli ten sam temat pojawia się w wielu źródłach (np. dwa portale RSS i film na YouTube omawiają tę samą ustawę lub premierę modelu AI), **musisz połączyć je w jedną kartę**.
- Wszystkie wykorzystane materiały umieść w polu `sources` tej jednej karty.
- Nie generuj dwóch osobnych kart opisujących to samo wydarzenie pod innym kątem, chyba że stanowią one odrębne, niezależne wydarzenia o dużym ciężarze gatunkowym.

---

## 4. Limity i priorytetyzacja
- **Maksymalna liczba kart dziennie:** **20 kart** (optymalnie 10–18, w zależności od natężenia dnia; nie zapełniaj limitu słabymi materiałami).
- **Skala priorytetu (`1–5`):**
  - `5` — przełomowe wydarzenie dnia (kryzys geopolityczny, kluczowa ustawa, duża premiera technologiczna, wyścig F1).
  - `4` — bardzo ważna informacja o szerokim wpływie.
  - `3` — istotna wiadomość branżowa lub krajowa warta odnotowania.
  - `2` — ciekawy kontekst lub mniejsza aktualizacja z wybranej kategorii.
  - `1` — informacja uzupełniająca (dołączać tylko przy małej liczbie ważniejszych tematów).

---

## 5. Struktura pojedynczej karty i wstępu
- **Wstęp dnia (`summary_intro`):** 2–3 zwięzłe zdania podsumowujące główne wątki dnia.
- **Karta (`digest_item`):**
  - `title`: konkretny, faktograficzny nagłówek (maks. ~90 znaków, zero clickbaitu).
  - `lead`: 1–2 zdania wyjaśniające sedno wydarzenia i dlaczego jest ważne.
  - `key_points`: tablica **3–4 krótkich, konkretnych punktów** (fakty, liczby, daty, konsekwencje).
  - `category`: jedna z 6 dozwolonych kategorii.
  - `priority`: liczba całkowita `1–5`.
  - `sources`: tablica obiektów `{ title, url, source_name, type }` wskazujących dokładne materiały źródłowe.
