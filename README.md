# Odsetki

Kalkulator odsetek za spóźnioną zapłatę. Liczy dzień po dniu, także gdy w trakcie opóźnienia zmieniła się stopa referencyjna NBP.

Wersja live: [piolunson.github.io/2026-12-21-odsetki](https://piolunson.github.io/2026-12-21-odsetki/)

## Co robi

- Odsetki ustawowe za opóźnienie (stopa NBP + 5,5 pkt proc.) i kapitałowe (NBP + 3,5 pkt).
- Odsetki maksymalne: dwukrotność stawek z Kodeksu cywilnego.
- Odsetki w transakcjach handlowych i gdy dłużnikiem jest publiczny podmiot leczniczy. Stawka jest zamrożona na półrocze: z 1 stycznia albo z 1 lipca.
- Własna stawka roczna, gdy umowa ustala inną wysokość.
- Podział okresu na odcinki przy każdej zmianie stopy. Rok odsetkowy ma 365 dni, także w roku przestępnym. Liczone od dnia po terminie do dnia zapłaty włącznie.
- Jednorazowa rekompensata 40, 70 albo 100 euro i jej równowartość w złotych według średniego kursu euro NBP.
- Szkice i dopisane stopy NBP zostają w przeglądarce (`localStorage`).

## Jak używać

1. Wpisz kwotę, termin płatności i datę zapłaty.
2. Wybierz rodzaj odsetek.
3. Skopiuj notę albo zapisz szkic.

## API

Kurs euro do rekompensaty: publiczne API Narodowego Banku Polskiego, bez klucza.

`https://api.nbp.pl/api/exchangerates/rates/a/eur/{od}/{do}/?format=json`

Bierzemy ostatni kurs z miesiąca poprzedzającego miesiąc wymagalności. Samo liczenie odsetek działa offline. Gdy nie ma sieci, rekompensata zostaje w euro.

## Stawki

Wbudowana historia stopy referencyjnej NBP od 1 stycznia 2016 do 5 marca 2026 (3,75%). Nowszą decyzję Rady Polityki Pieniężnej można dopisać w kalkulatorze — zostaje tylko na tym urządzeniu.

To narzędzie pomocnicze, nie porada prawna.

## Licencja

MIT
