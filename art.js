const fs = require("fs");
fs.mkdirSync("client/public/images", { recursive: true });
const titles = [
  "Afterlight",
  "The Last Monsoon",
  "Red Meridian",
  "Paper Moons",
  "Black Tide",
  "Valley of Fire",
  "Neon Signal",
  "A Quiet Summer",
  "The Crossing",
  "Lost in Orbit",
  "Salt & Sky",
  "Night Train",
  "Echo Hills",
  "The North Wall",
  "Wild Bloom",
  "Cloud Atlas 9",
  "Last Light",
  "Mirage",
];
const colors = [
  "101327 f36b37 ffe7a9",
  "07373f 43a2a5 ffe4af",
  "2a0814 e12528 ffa362",
  "512140 ed896e fce7b3",
  "08112d 23578a aef7fb",
  "4e1012 d7551e f5ce55",
  "19163e 9555ea 79e9ff",
  "67503d e6ac66 fff6b0",
  "051424 298084 d9f9c4",
];
let seed = 24;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const many = (n, cb) => Array.from({ length: n }, (_, i) => cb(i)).join("");
for (let i = 0; i < 18; i++)
  for (const wide of [false, true]) {
    const [dark, mid, light] = colors[i % 9].split(" ").map((c) => "#" + c);
    const w = wide ? 1600 : 600,
      cx = wide ? 1120 : 300,
      cy = 310 + (i % 4) * 54,
      r = i % 3 === 0 ? 247 : 112;
    const sky = many(
      320,
      () =>
        '<circle fill="white" opacity="' +
        rand() +
        '" cx="' +
        rand() * w +
        '" cy="' +
        rand() * 490 +
        '" r="' +
        rand() * 1.8 +
        '"/>',
    );
    const terrain = many(6, (n) => {
      let y = 490 + n * 57;
      let points = "M0 900 ";
      for (let x = 0; x <= w; x += 10) {
        const d = Math.abs(x - cx) / w;
        y += rand() * 32 - 16;
        const h =
          490 +
          n * 57 +
          (y - 490 - n * 57) * 0.45 -
          250 * d +
          Math.sin(x / 60 + n) * 24;
        points += "L" + x + " " + Math.round(h);
      }
      return (
        '<path d="' +
        points +
        " L" +
        w +
        ' 900Z" fill="' +
        (n === 5 ? "#080913" : dark) +
        '" opacity="' +
        (0.2 + n * 0.14) +
        '"/>'
      );
    });
    const city =
      i % 3 === 2
        ? many(45, () => {
            const x = rand() * w,
              y = 340 + rand() * 300;
            return (
              '<rect x="' +
              x +
              '" y="' +
              y +
              '" width="38" height="350" fill="' +
              dark +
              '"/>' +
              many(
                9,
                (k) =>
                  '<rect x="' +
                  (x + 8) +
                  '" y="' +
                  (y + 12 + k * 19) +
                  '" width="4" height="3" fill="' +
                  light +
                  '"/>',
              )
            );
          })
        : "";
    const figure =
      '<g fill="#080913" transform="translate(' +
      cx +
      " 698) scale(" +
      (wide ? 1.15 : 1.5) +
      ')"><circle cy="-104" r="12"/><path d="M-11 -94L-19 -88 -26 -46 -21 -45 -14 -67 -13 -37 -15 0 -6 0 0 -39 7 0 15 0 12 -41 15 -72 21 -45 26 -46 19 -88 10 -94Z"/><path d="M-12 -90 Q-77 -73 -109 -51 Q-76 -54 -53 -48 L-12 -37Z" fill="' +
      (i % 2 ? dark : "#9b2016") +
      '"/></g>';
    const title = titles[i].toUpperCase().replace("&", "&amp;");
    fs.writeFileSync(
      "client/public/images/" + (wide ? "w" : "") + i + ".svg",
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="900" viewBox="0 0 ${w} 900">
 <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${dark}"/><stop offset=".56" stop-color="${mid}"/><stop offset=".74" stop-color="${light}"/></linearGradient>
 <radialGradient id="sun" cx=".38" cy=".95" r=".88"><stop stop-color="${light}"/><stop offset=".62" stop-color="${mid}"/><stop offset=".98" stop-color="${dark}"/><stop offset="1" stop-color="${light}"/></radialGradient>
 <filter id="grain"><feTurbulence baseFrequency=".52" numOctaves="3" stitchTiles="stitch"/></filter></defs>
 <path fill="url(#sky)" d="M0 0H${w}V900H0Z"/>${sky}
 <circle cx="${cx}" cy="${cy}" r="${r}" fill="${i % 3 === 0 ? "url(#sun)" : light}"/>
 ${i % 3 === 0 ? `<ellipse cx="${cx}" cy="${cy}" rx="437" ry="19" fill="none" stroke="${light}" stroke-width="5" opacity=".55" transform="rotate(-22 ${cx} ${cy})"/>` : ""}
 ${city}${terrain}<path d="M0 800L${cx - 90} 699 ${cx + 30} 687 ${w} 820 V900H0Z" fill="#080913"/>${figure}
 <rect width="100%" height="100%" filter="url(#grain)" opacity=".15" style="mix-blend-mode:screen"/>
 ${wide ? "" : `<text x="300" y="814" fill="white" font-family="${i % 2 ? "Georgia" : "Arial"}" font-weight="bold" font-size="${Math.min(76, 770 / titles[i].length)}" text-anchor="middle" letter-spacing="2">${title}</text><text x="300" y="858" text-anchor="middle" font-family="Arial" font-size="15" fill="${light}" letter-spacing="6">A CINEORA ORIGINAL</text>`}</svg>`.replace(/[ \t]+$/gm, ""),
    );
  }
