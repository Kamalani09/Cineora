import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import inter from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import { when, tiers } from "./core";

export async function downloadTicket(b, qr) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await (await fetch(inter)).arrayBuffer(), {
    subset: true,
  });
  const page = doc.addPage([480, 670]);
  const ink = rgb(0.07, 0.07, 0.11),
    red = rgb(0.82, 0.03, 0.18),
    gray = rgb(0.31, 0.32, 0.38);
  const white = rgb(1, 1, 1);
  function line(text, x, y, size = 13, color = ink, width = 416) {
    const value = String(text).replace(/[\r\n]+/g, " ");
    page.drawText(value, {
      x,
      y,
      size: Math.min(size, width / font.widthOfTextAtSize(value, 1)),
      font,
      color,
    });
  }
  doc.setTitle("Cineora - " + b.details.title);
  page.drawRectangle({ x: 0, y: 594, width: 480, height: 76, color: ink });
  page.drawRectangle({ x: 0, y: 589, width: 480, height: 5, color: red });
  line("C I N E O R A", 32, 624, 22, white);
  line(
    b.status === "confirmed" ? "CONFIRMED" : "CANCELLED",
    340,
    626,
    13,
    white,
  );
  const d = b.details;
  line(d.title, 32, 540, 27);
  line(d.theatre, 32, 508, 16);
  line([d.screen, d.language, d.format].filter(Boolean).join("  /  "), 32, 484);
  line("SHOWTIME", 32, 437, 11, gray);
  line(when(b.start) + " IST", 32, 412, 17);
  line("SEATS  /  " + b.seats.length + " TICKET(S)", 32, 368, 11, gray);
  b.seats.forEach((key, i) =>
    line(
      key + "  " + tiers[d.tiers[i]],
      32 + (i % 3) * 140,
      341 - Math.floor(i / 3) * 24,
      14,
      ink,
      136,
    ),
  );
  line(
    (b.status === "confirmed" ? "Paid" : "Refunded") +
      "  INR " +
      (b.total / 100).toFixed(2) +
      "   /   Simulated payment",
    32,
    269,
    15,
    red,
  );
  page.drawLine({
    start: { x: 32, y: 239 },
    end: { x: 448, y: 239 },
    color: gray,
    thickness: 0.6,
    dashArray: [4, 4],
  });
  const png = await doc.embedPng(qr.toDataURL("image/png"));
  page.drawImage(png, { x: 20, y: 66, width: 150, height: 150 });
  line("BOOKING ID", 180, 177, 11, gray);
  line(b._id, 180, 153, 13, ink, 265);
  line("TICKET REFERENCE", 180, 114, 11, gray);
  line(b.ticket, 180, 91, 11, ink, 265);
  line("Demonstration ticket  /  No real admission", 32, 32, 11, gray);
  const url = URL.createObjectURL(
    new Blob([await doc.save()], { type: "application/pdf" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "Cineora-" + b._id + ".pdf";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
