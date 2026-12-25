# 灵宝素材

内置 image_gen 生成的透明图集放在 [relics.png](../../apps/web/public/pets/spirits/relics.png)。行列顺序与 `src/Relic.tsx` 一致。图片含透明边距，替换时同步调整该组件中的切片坐标。装扮动画使用 `src/outfit.css`，专属技能使用 `src/TalentArt.tsx` 和 `src/talent.css`，旧衣橱的 JSX 图层保留给相册。

## 原图提示词

Create one production sprite atlas on true alpha, wide 7:5 aspect. EXACT grid of seven equal columns by five equal rows. 35 isolated small fantasy treasure icons, perfectly centered at each cell center. Leave outer 14% clear empty padding INSIDE EVERY CELL on all sides. No separators, no boxes, no text or labels, no characters, no backgrounds or scenery. Match exquisite luminous children's storybook 3D fantasy spirit animal illustration, softly sculpted enamel, polished gemstones, rich gold bevelled filigree, clean bold silhouettes readable at 64px. Each column has its own magical theme. 
Top row, in order left to right: diagonal rose pink crystal crescent star magic wand for unicorn, emerald dragon orb, navy faceted ice orb, vermilion fireball, white fox's golden bell on red cord, turquoise jade pendant, gold pearl with white wings.
Second row: violet crystal ball with stars, gold green Chinese calligraphy brush, blue gold compass, scarlet sun wheel, golden hourglass, open teal magic book, gold gourd.
Third row: curved rainbow arch, unfurled ink landscape scroll, navy orbiting planets, shower of red comets, drifting pink sakura flowers, teal constellation chart, cluster of seven precious gems.
Fourth row: circular flat magical sigils with open translucent centers, ornate thin rings viewed head on. Pink star and crescent circle, green cloud circle, blue bagua circle, red flame circle, fox full moon circle, jade glyph circle, golden sunburst circle.
Fifth row: magical skill emblems. rainbow shooting star, green dragon made of ink, blue water shield, roaring flame lion, pink snowflake with petals, glowing open golden book with multicolor sparks, faceted yellow gem on gold dust.
Maintain precise 7 across x 5 down regular alignment. No dark outline, no emojis.

## 透明背景修订

Remove all background from the 35 isolated objects of this sprite atlas, keep exact 7x5 grid, same objects, same order and size. Erase every bit of colored mist and light, glows, drop shadows and all surrounding haze including inside all the rings. Need pure binary transparency around all icons, sharp clean die cuts and clear gutters, all floating separately. No checkerboard. No text.
