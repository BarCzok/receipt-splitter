# splitIt — lokalny backend

Serwer działa w Node.js 24+ z npm. Pliki `.mts` to moduły TypeScript uruchamiane bez kompilacji do osobnego katalogu. Z katalogu głównego repozytorium wykonaj

```sh
cd server
npm ci
npm start
```

Serwer nasłuchuje wyłącznie na `127.0.0.1`. Zatrzymaj go przez Ctrl+C. Telefon w tej samej sieci nie ma dostępu do tego adresu na komputerze.

## Sprawdzenie API

W drugim terminalu uruchom

```sh
curl -i http://127.0.0.1:3000/health
curl -i -F 'image=@/sciezka/do/paragonu.jpg;type=image/jpeg' http://127.0.0.1:3000/api/receipts/analyze
```

Pierwsze żądanie zwraca `200` i `{"status":"ok"}`. Drugie wymaga rzeczywistej ścieżki do zdjęcia. Po poprawnej walidacji odpowiedź `501 ANALYSIS_NOT_IMPLEMENTED` jest oczekiwana. Żadna strategia nie łączy się z usługą AI.

| HTTP | Znaczenie |
|---|---|
| 400 | Oczekiwano jednego pliku w polu `image`, bez innych pól |
| 411 | Brak Content-Length lub przesyłanie fragmentami |
| 413 | Przekroczony limit bajtów pliku albo żądania |
| 415 | Nieobsługiwany format lub niezgodność MIME |
| 422 | Pusty, uszkodzony lub zbyt duży po zdekodowaniu obraz |
| 501 | Brak implementacji analizy |
| 502 | Błąd dostawcy lub niepoprawny wynik |
| 504 | Upłynął czas analizy |

Obsługiwane są pojedyncze zdjęcia JPEG, PNG i WebP w `multipart/form-data`. HEIC wymaga wcześniejszej konwersji. Limit pliku wynosi 10 MiB, całego żądania dodatkowe 16 KiB na nagłówki części i separatory, a obrazu 25 mln pikseli. Odbiór żądania ma limit 15 s. Dekodowanie i analiza mają osobne limity czasu, domyślnie po 30 s. Plik pozostaje w pamięci na czas obsługi żądania. Serwer nie rejestruje treści żądań ani odpowiedzi.

## Konfiguracja i rozwój

Opcjonalnie utwórz `server/.env` według `.env.example`. Wartości domyślne działają bez tego pliku. Zmiany wymagają ponownego uruchomienia. Zmienne środowiskowe procesu mają pierwszeństwo.

- `PORT` zmienia port. Adres nasłuchu jest stały.
- `MAX_IMAGE_SIZE_MB` i `MAX_IMAGE_PIXELS` pozwalają obniżyć limity.
- `ANALYSIS_TIMEOUT_MS` przyjmuje od 1 do 120000 ms. Limit dekodera jest zaokrąglany w górę do sekund.
- `AI_PROVIDER` obsługuje `disabled` (domyślnie), `openai` i `gemini`. Dwie ostatnie opcje wymagają niepustej nazwy w `AI_MODEL`. Nie są potrzebne żadne klucze.

Fabryka wybiera implementację `ReceiptAnalyzer` na podstawie konfiguracji serwera. Przyszły adapter musi respektować `AbortSignal` i mapować odpowiedź na `ReceiptAnalysis` z `src/types/receiptAnalysis.mts`. Nieczytelne pola mają wartość `null`. Kwoty są liczbami całkowitymi w najmniejszej jednostce waluty. Pozycje w ostrzeżeniach numerujemy od zera. Wspólny walidator zachowuje odczytaną sumę i dodaje ostrzeżenie, gdy różni się ona od sumy znanych cen wszystkich pozycji.

Klient nie wybiera modelu. Przed włączeniem takiej możliwości należy ograniczyć wybór do zatwierdzonych na serwerze par dostawca–model, określić limity kosztów oraz zasady przekazywania i retencji zdjęć, w tym usuwania metadanych.

## Testy

W katalogu `server/` uruchom `npm test` oraz `npm run typecheck`. Testy wykorzystują lokalne obrazy generowane w pamięci i wywołują trasy Fastify bez otwierania portu.
