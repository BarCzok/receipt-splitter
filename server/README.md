# splitIt — lokalny backend

Serwer działa w Node.js 24+ z npm. Pliki `.mts` to moduły TypeScript uruchamiane bez kompilacji do osobnego katalogu. Z katalogu głównego repozytorium wykonaj

```sh
cd server
npm ci
npm start
```

Domyślnie serwer nasłuchuje wyłącznie na `127.0.0.1`. Zatrzymaj go przez Ctrl+C. Telefon w tej samej sieci nie ma dostępu do tego adresu na komputerze.

## Pierwsza analiza przez Gemini

W `server/.env` ustaw poniższe wartości i zachowaj własny `GEMINI_API_KEY` wyłącznie w tym pliku lub w środowisku procesu serwera.

```dotenv
AI_PROVIDER=gemini
AI_MODEL=gemini-3.1-flash-lite
RECEIPT_LANGUAGE=pl
```

Po zmianach uruchom ponownie `npm start`. W drugim terminalu sprawdź dostępność lokalnego serwera. Ten test nie kontaktuje się z Google ani nie sprawdza poprawności klucza.

```sh
curl -i http://127.0.0.1:3000/health
```

Następne polecenie wysyła zdjęcie przez lokalny serwer do Google i może wiązać się z opłatą. Użyj testowego zdjęcia bez danych osobowych i metadanych lokalizacji. Serwer przekazuje oryginalne bajty obrazu, w tym ewentualne metadane. Podmień ścieżkę na własną. Nie umieszczaj klucza w poleceniu.

```sh
curl -i --max-time 75 -F 'image=@/sciezka/do/paragonu.jpg;type=image/jpeg' \
  http://127.0.0.1:3000/api/receipts/analyze
```

Dla PNG lub WebP dopasuj `type` do zawartości pliku. Przy odpowiedzi `200` porównaj `merchantName`, `currencyCode`, `totalMinor` i `items` ze zdjęciem. Sprawdź `warnings` nawet przy poprawnym statusie. Dla PLN 1234 oznacza 12,34 zł. SDK wykonuje jedną próbę. Przekroczenie limitu czasu nie gwarantuje, że dostawca nie przetworzył żądania. Po teście zatrzymaj serwer lub przywróć `AI_PROVIDER=disabled` i uruchom go ponownie.

| HTTP | Znaczenie |
|---|---|
| 400 | Oczekiwano jednego pliku w polu `image`, bez innych pól |
| 411 | Brak Content-Length lub przesyłanie fragmentami |
| 413 | Przekroczony limit bajtów pliku albo żądania |
| 415 | Nieobsługiwany format lub niezgodność MIME |
| 422 | Pusty, uszkodzony lub zbyt duży po zdekodowaniu obraz |
| 429 | Limit zapytań lub wyczerpana kwota dostawcy |
| 501 | Analiza wyłączona lub wybrano niezaimplementowaną strategię OpenAI |
| 502 | Błąd dostawcy lub niepoprawny wynik |
| 503 | Brak klucza, błąd konfiguracji lub niedostępność dostawcy |
| 504 | Upłynął czas analizy |

Obsługiwane są pojedyncze zdjęcia JPEG, PNG i WebP w `multipart/form-data`. HEIC wymaga wcześniejszej konwersji. Limit pliku wynosi 10 MiB, całego żądania dodatkowe 16 KiB na nagłówki części i separatory, a obrazu 25 mln pikseli. Odbiór żądania ma limit 15 s. Dekodowanie i analiza mają osobne limity czasu, domyślnie po 30 s. Plik pozostaje w pamięci na czas obsługi żądania. Serwer nie rejestruje treści żądań ani odpowiedzi.

## Konfiguracja i rozwój

Opcjonalnie utwórz `server/.env` według `.env.example`. Wartości domyślne działają bez tego pliku. Zmiany wymagają ponownego uruchomienia. Zmienne środowiskowe procesu mają pierwszeństwo.

- `PORT` zmienia port. Adres nasłuchu jest stały.
- `MAX_IMAGE_SIZE_MB` i `MAX_IMAGE_PIXELS` pozwalają obniżyć limity.
- `ANALYSIS_TIMEOUT_MS` przyjmuje od 1 do 120000 ms. Limit dekodera jest zaokrąglany w górę do sekund.
- `RECEIPT_LANGUAGE` określa język opisów produktów. Domyślne `pl` działa również bez wpisu w pliku. Zmiana np. na `de` wymaga tylko restartu serwera. Gemini tłumaczy w ramach jednego żądania, zachowując sprzedawcę, marki, producentów, warianty i nazwy własne. Komunikaty ostrzeżeń pozostają po angielsku.
- `AI_PROVIDER` obsługuje `disabled` (domyślnie), `openai` i `gemini`. Dwie ostatnie opcje wymagają niepustej nazwy w `AI_MODEL`. Gemini wymaga zmiennej `GEMINI_API_KEY`. Model jest wybierany przez konfigurację serwera.

Fabryka wybiera implementację `ReceiptAnalyzer` na podstawie konfiguracji serwera. Każdy adapter musi respektować `AbortSignal` i mapować odpowiedź na `ReceiptAnalysis` z `src/types/receiptAnalysis.mts`. Nieczytelne pola mają wartość `null`. Kwoty są liczbami całkowitymi w najmniejszej jednostce waluty. Pozycje w ostrzeżeniach numerujemy od zera. Wspólny walidator zachowuje odczytaną sumę i dodaje ostrzeżenie, gdy różni się ona od sumy znanych cen wszystkich pozycji.

Klient nie wybiera modelu. Przed włączeniem takiej możliwości należy ograniczyć wybór do zatwierdzonych na serwerze par dostawca–model, określić limity kosztów oraz zasady przekazywania i retencji zdjęć, w tym usuwania metadanych.

## Weryfikacja odczytu

Backend porządkuje odstępy w nazwach, normalizuje rozpoznane jednostki bez przeliczania ilości oraz sprawdza kod waluty według listy obsługiwanej przez Node.js. Nieznana waluta daje `null` i `UNKNOWN_CURRENCY`. Przed użyciem kwot trzeba wtedy zweryfikować zarówno walutę, jak i skalę kwot.

Niepełne pozycje zachowują kolejność i otrzymują ostrzeżenia z `itemIndex` oraz `field`. Przy brakującej cenie lub sumie backend nie wylicza różnicy. Jeśli wszystkie ceny i suma są znane, rozbieżność powoduje `TOTAL_MISMATCH`. Ujemne lub ułamkowe kwoty w jednostkach minor, nieobsługiwane jednostki i niepoprawne ilości nadal powodują odrzucenie odpowiedzi.

Model uwzględnia jednoznaczny rabat tylko raz w cenie pozycji. Nieprzypisane rabaty (`DISCOUNT_UNCERTAIN`), oddzielne opłaty (`ADDITIONAL_CHARGE`) i zwroty (`RETURN`) są opisane w ostrzeżeniach. Backend nie przelicza korekt na podstawie tych opisów. Ich treść trzeba sprawdzić ze zdjęciem.

## Testy

W katalogu `server/` uruchom `npm test` oraz `npm run typecheck`. Testy wykorzystują lokalne obrazy generowane w pamięci i wywołują trasy Fastify bez otwierania portu. Testy Gemini podstawiają własny transport HTTP i nie wymagają klucza ani dostępu do sieci.

### Test na iPhonie w zaufanej sieci Wi-Fi

W katalogu server uruchom `NODE_ENV=development npm run start:lan -- "$(ipconfig getifaddr en0)"`
(macOS, Wi-Fi na en0). Możesz podać prywatny adres IPv4 komputera ręcznie.
Sprawdź w Safari na telefonie `http://ADRES:3000/health`. W katalogu głównym
wpisz do .env.local `EXPO_PUBLIC_API_URL=http://ADRES:3000` i uruchom
`npx expo start --lan`. Użyj portu z komunikatu serwera. Zezwól na dostęp do sieci lokalnej.
Klucz pozostaje w server/.env. HTTP nie szyfruje zdjęć, a każdy z dostępem do
portu może wywołać płatną analizę. Nie przekierowuj portu. Po testach użyj Ctrl+C.
Anulowanie oczekiwania w aplikacji nie cofa zapytania już przyjętego przez AI.
