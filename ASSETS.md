# Ресурсы STRIKE 11

## Модели и движение

Использованы графические данные [MakeHuman](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) по [CC0 1.0, раздел C](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md). Авторы включают Data Collection AB, Joel Palmius, Jonas Hauquier и Manuel Bastioni.

В `tools/kit.py` базовая сетка hm08, два набора морфов взрослого мужского тела, поверхности одежды, глаз и волос преобразуются в модель игрока. Веса default_weights.mhw сводятся к игровому скелету на основе default.mhskel. Из walk1.bvh извлекаются четыре канала цикла ходьбы. Удары, прыжки и другие футбольные движения рассчитываются в игре. Данные игрового скелета и три варианта детализации записаны в `src/athlete.json`. Болельщики на трибунах используют проекции этой же сетки.

## Поле

[Grass001, ambientCG](https://ambientcg.com/view?id=Grass001) распространяется по [CC0](https://docs.ambientcg.com/license/). Четыре исходные карты 1K получены из [копии комплекта](https://github.com/SethJ-2006/GDAD-UnityPractical-2026-CRE340/tree/5070013a274fa78c412f65f5695a616b123864af/Assets/_CRE343%20-%20VFX%20Tutorials/Textures/Stylised%20Textures/Grass001_1K) и конвертированы в WebP. Используется только комплект ambientCG. Стадион собран в коде проекта.

## Сборка

Все готовые ресурсы локальны. Для повторной подготовки запустите `bash tools/assets.sh` из корня после `npm ci` с Python 3, NumPy, SciPy, curl и ImageMagick. Скрипт проверяет контрольные суммы до конвертации. Копия лицензии находится в `public/art/CC0.txt`.
