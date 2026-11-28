# Моховая

Браузерный 3D-квест о Петербурге 1990-х. В первом задании «Снимок без адреса» нужно найти место по записке фотографа, сверить номер дома и снять ворота с улицы. Действие начинается у перекрёстка Моховой с Пестеля. В главном меню есть свободная прогулка.

## Запуск

Открой [игру на GitHub Pages](https://djrozzo-glitch.github.io/spb-quest/) в настольном браузере с WebGL 2. Для игры без интернета скачай [автономный HTML](play/mokhovaya-quest.html) кнопкой **Download raw file** в GitHub.

Для разработки нужен Node.js 20.19+ или 22.12+.

```sh
npm ci
npm run dev
```

`npm run build` проверяет TypeScript и собирает статическую версию в `dist`. HTML-шаблон игры находится в `src/index.html`.

GitHub Pages публикует корень ветки `main`. После изменений в игре выполни `npm run build:offline` и добавь в коммит сгенерированные `index.html` и `play/mokhovaya-quest.html` вместе с исходниками.

## Управление

- WASD — ходьба. Для обзора используй мышь или ← → и Page Up / Page Down.
- J — записная книжка. E — осмотреть ворота. F — сделать снимок.
- Esc — пауза.

## Источники

- [Адресный атлас Моховой](research/mokhovaya-atlas.html)
- [Карта домов с фото и чертежами](research/mokhovaya-map.html)
- [Современные контуры зданий и улиц в GeoJSON](research/mokhovaya-area.geojson)
- [Улица, 1991 год](https://pastvu.com/p/1600143)
- [Ворота №27–29, 1993 год](https://russiainphoto.ru/photos/227241/)

Контуры © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. История вымышлена. Высоты, фасады и отделка в 3D приближённые. Архивные снимки открываются у источников.

У Пестеля и ворот №27–29 лицевые стены домов №22, 24, 25, 26, 27–29, 28 и 30 собраны из геометрии. В стенах есть углублённые проёмы, отдельные переплёты, карнизы и балконы. Размеры заданы в метрах в `src/elevations.ts`. Для №26 двадцать осей и отметки этажей сняты с архивного фасада и масштабированы по ширине контура здания. Пропорции остальных стен оценены по чертежам и фотосъёмке. Лепнина, крыши и дворовые фасады местами упрощены.

- [№26. ЦГИА СПб, ф. 513, оп. 102, д. 4268, л. 172–178](https://saintcapybaras.com/Home/GetStateExamination/5138?page=46#page=96)
- [№27–29. ЦГИА СПб, ф. 513, оп. 102, д. 4269, л. 128–145](https://saintcapybaras.com/Home/GetStateExamination/5101?page=46#page=138)
- [№28. Предмет охраны дома Резанова](https://saintcapybaras.com/Home/GetStateExamination/1854?page=29#page=160)

Предыдущие версии находятся в [prototypes](prototypes) и [play](play). Каталог исторических материалов о «Тоннеле» лежит в [research](research/tunnel-references.html).

## Кассета до полуночи

[Открыть «Сикейроса» на GitHub Pages](https://djrozzo-glitch.github.io/spb-quest/sikeyrosa/). От метро «Озерки» нужно пройти через Есенина и остановку «Школа» до проспекта Художников, чтобы найти две записи и собрать кассету. Есть свободная прогулка, карта, управление с клавиатуры и на сенсорном экране. Если WebGL 2 недоступен, квест работает в виде сверху. [Автономный HTML](play/sikeyrosa-quest.html) содержит всю сцену и геоданные.

Современные контуры зданий, дороги, дорожки, трамвайные пути, остановки, озеленение и часть дворовых объектов взяты из [OpenStreetMap](https://www.openstreetmap.org/#map=16/60.0351/30.3306). Сюжет вымышлен, оформление отсылает к 1990-м. Материалы и фасады построены процедурно. Высоты без тегов `height` или `building:levels` оценочные.

Снимок выгружен 28 ноября 2026 года. Производный набор [osm.json](src/sikeyrosa/osm.json) распространяется под ODbL 1.0. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Для разработки используй `npm run dev` и маршрут `/sikeyrosa/`. `npm run build:offline` обновляет страницы обеих игр на GitHub Pages и их автономные копии в `play/`.

Чтобы обновить геоданные, скачай [выгрузку OSM API](https://api.openstreetmap.org/api/0.6/map?bbox=30.3077,60.0295,30.3475,60.0421) в XML и запусти импорт.

```sh
python3 scripts/import-sikeyrosa-osm.py path/to/osm.xml src/sikeyrosa/osm.json --retrieved YYYY-MM-DD
npm run build:offline
```
