import { jsPDF } from "jspdf";

type Report = {
  title: string;
  created: string;
  body: string;
  sources: { url: string; title: string }[];
};
const ink = "#102749",
  text = "#334B66",
  blue = "#1757CA",
  teal = "#00796F",
  muted = "#546B88",
  white = "#FFFFFF";
const colors = [blue, teal, "#7044B6", "#A3530B"];
const tints = ["#E9F1FF", "#DCF7EF", "#F0EBFF", "#FFF1DE"];
function clean(s: string) {
  return s
    .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\u202f/g, " ")
    .replace(/→/g, " to ")
    .trim();
}
function sourceUrl(value: string, origin: string) {
  try {
    if (!value.trim() || value.startsWith("/saved#alert-")) return null;
    const url = new URL(value, origin);
    if (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url;
  } catch {}
  return null;
}
type Section = { heading: string; lines: string[] };
export function sections(body: string, title: string) {
  const groups: Section[] = [];
  const lines = body.split(/\r?\n/);
  // Older generations sometimes used a zero-based reference list.
  const zero = lines.some((s) => s.includes("[0]"));
  let inReferences = false;
  for (const raw of lines) {
    const line = clean(raw);
    if (!line || /^([-*_ ]{3,}|\s*)$/.test(line)) continue;
    const heading = line.replace(/^#+\s*/, "").replace(/^\d+[.)]\s+/, "");
    if (/^(?:references|sources|bibliography|source list):?$/i.test(heading)) {
      inReferences = true;
      continue;
    }
    if (inReferences) {
      if (!/^#+\s/.test(line)) continue;
      inReferences = false;
    }
    if (
      !groups.length &&
      (/^(?:date|prepared by|prepared for):/i.test(line) ||
        /^#\s/.test(line) ||
        line.toLowerCase() === title.toLowerCase())
    )
      continue;
    const normalized = (str: string) =>
      str.replace(
        /\[(\d+)\]/g,
        (_, n) => "[" + (Number(n) + Number(zero)) + "]",
      );
    if (
      /^#+\s/.test(line) ||
      (/^\d+[.)]\s+/.test(line) &&
        (/\*\*/.test(raw) ||
          (title === "Action plan" && !line.endsWith("?")))) ||
      (/^\*\*[^*]+\*\*$/.test(raw.trim()) && !line.includes(":"))
    ) {
      groups.push({ heading: normalized(heading), lines: [] });
    } else {
      if (!groups.length)
        groups.push({ heading: "Executive overview", lines: [] });
      groups[groups.length - 1].lines.push(normalized(line));
    }
  }
  return groups;
}

export function decisionPdf(doc: Report, origin: string) {
  const pdf = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  const W = pdf.internal.pageSize.getWidth(),
    H = pdf.internal.pageSize.getHeight(),
    L = 37,
    R = W - L,
    B = H - 57;
  const date = new Date(doc.created).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const links = doc.sources.map((s) => sourceUrl(s.url, origin));
  pdf.setProperties({ title: doc.title + " | RivalMap", author: "RivalMap" });
  function font(size: number, bold = false) {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
  }
  function write(
    s: string,
    x: number,
    y: number,
    size: number,
    color = ink,
    bold = false,
    right = false,
  ) {
    font(size, bold);
    pdf.setTextColor(color);
    pdf.text(s, x, y, { align: right ? "right" : "left" });
  }
  function rule(x: number, y: number, end: number, color = "#DCE5EF") {
    pdf.setDrawColor(color);
    pdf.setLineWidth(0.7);
    pdf.line(x, y, end, y);
  }
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    r = 0,
  ) {
    pdf.setFillColor(color);
    pdf.roundedRect(x, y, w, h, r, r, "F");
  }
  function wrap(s: string, w: number, z: number, bold = false): string[] {
    font(z, bold);
    return pdf.splitTextToSize(s, w);
  }
  function linked(
    s: string,
    x: number,
    y: number,
    z: number,
    bold = false,
    col = text,
  ) {
    for (const part of s.split(/(\[\d+\])/)) {
      const i = /^\[(\d+)\]$/.exec(part);
      const url = i ? links[Number(i[1]) - 1] : null;
      write(part, x, y, z, url ? blue : col, bold);
      const w = pdf.getTextWidth(part);
      if (url) {
        pdf.link(x, y - z, w, z + 3, { url: url.href });
        rule(x, y + 1.5, x + w, blue);
      }
      x += w;
    }
  }
  const compact = doc.title === "Board brief";
  const gap = compact ? 5 : 10;
  let y = 0;
  function header(first = false) {
    if (!first) pdf.addPage();
    const height = first ? (compact ? 103 : 142) : 68;
    box(0, 0, W, height, ink);
    // Crop the contour motif to the masthead.
    pdf.saveGraphicsState();
    pdf
      .rect(W - 196, 0, 196, height, null)
      .clip()
      .discardPath();
    for (let i = 0; i < 13; i++) {
      pdf.setLineWidth(1);
      pdf.setDrawColor(i % 3 === 0 ? "#238CB4" : "#205384");
      pdf.ellipse(W - 20 + i * 4, height + 12, 63 + 14 * i, 25 + i * 11);
    }
    pdf.restoreGraphicsState();
    box(L, 22, 23, 23, "#296AF5", 6);
    for (let j = 0; j < 3; j++)
      box(L + 5 + j * 5, 34 - j * 3, 3, 6 + j * 3, white, 1);
    write("RivalMap", L + 31, 39, 16, white, true);
    write(date, R, 38, 10, white, true, true);
    if (first) {
      write(doc.title, L, compact ? 82 : 92, compact ? 27 : 32, white, true);
      if (!compact)
        write(
          "EXECUTIVE INTELLIGENCE     /     " +
            doc.sources.length +
            " SOURCE" +
            (doc.sources.length === 1 ? "" : "S"),
          L,
          119,
          9,
          "#9FDFEF",
          true,
        );
    } else write(doc.title, L + 131, 38, 11, "#C7DBFB", true);
    box(0, height, W * 0.73, 3, "#2868F0");
    box(W * 0.73, height, W * 0.27, 3, "#12BEAB");
    y = height + (compact ? 18 : 25);
  }
  header(true);
  const groups = sections(doc.body, doc.title);
  groups.forEach((section, index) => {
    const n = index % colors.length,
      accent = colors[n];
    const heads = wrap(section.heading, R - L - 52, 15, true);
    const hh = 23 + heads.length * 18;
    const rows = section.lines.map((line) => {
      const pair = /^([-*] )?([\w &/()-]{2,23}):\s+(.+)$/.exec(line);
      const bullet = /^[-*•] /.test(line);
      const indent = pair ? 126 : bullet ? 16 : 0;
      const lines = wrap(
        pair ? pair[3] : line.replace(/^[-*•] /, ""),
        R - L - indent - 10,
        11,
      );
      return {
        lines,
        indent,
        label: pair ? pair[2] : "",
        bullet,
        height: lines.length * 15.2 + gap,
      };
    });
    const total = hh + rows.reduce((sum, r) => sum + r.height, 0) + gap + 4;
    if (
      y + Math.min(total, hh + 85) > B ||
      (total < B - 93 && y + total > B && y > 170)
    )
      header();
    function heading() {
      box(L, y, R - L, hh - 5, tints[n], 7);
      box(L + 9, y + 7, 25, hh - 19, accent, 5);
      write(
        String(index + 1).padStart(2, "0"),
        L + 15,
        y + hh / 2 + 1,
        10,
        white,
        true,
      );
      heads.forEach((s, i) =>
        linked(s, L + 44, y + 22 + i * 18, 15, true, ink),
      );
      y += hh + 4;
    }
    heading();
    for (const row of rows) {
      if (y + row.height > B && row.height < B - 93 - hh - 10) {
        header();
        heading();
      }
      let label = row.label;
      for (const [j, s] of row.lines.entries()) {
        if (y + 16 > B) {
          header();
          heading();
        }
        if (label) {
          const size = Math.min(
            10,
            110 / Math.max(1, pdf.getStringUnitWidth(label)),
          );
          write(label, L + 5, y + 11, size, accent, true);
          label = "";
        } else if (j === 0 && row.bullet) box(L + 6, y + 5, 5, 5, accent, 2);
        linked(s, L + 5 + row.indent, y + 11, 11);
        y += 15.2;
      }
      y += gap;
    }
    y += gap;
  });
  if (doc.sources.length) {
    const sourceRows = doc.sources.map((s) =>
      wrap(clean(s.title), R - L - 129, 10.5, true),
    );
    const sourceHeight = sourceRows.reduce(
      (sum, lines) => sum + lines.length * 13 + 23,
      42,
    );
    if (y + Math.min(sourceHeight, B - 93) > B) header();
    function sourceHeading() {
      write("Sources", L, y + 16, 17, ink, true);

      rule(L, y + 27, R);
      y += 31;
    }
    sourceHeading();
    sourceRows.forEach((lines, i) => {
      const url = links[i],
        h = lines.length * 13 + 23;
      if (y + h > B) {
        header();
        sourceHeading();
      }
      write("[" + (i + 1) + "]", L + 3, y + 19, 10, teal, true);
      lines.forEach((s, j) =>
        write(s, L + 31, y + 19 + j * 13, 10.5, url ? blue : text, true),
      );
      if (url) {
        box(R - 83, y + h / 2 - 10, 83, 20, "#EAF2FF", 5);
        write("Open source", R - 76, y + h / 2 + 3, 9, blue, true);
        pdf.setDrawColor(blue);
        pdf.setLineWidth(1);
        pdf.line(R - 14, y + h / 2 + 3, R - 8, y + h / 2 - 3);
        pdf.line(R - 14, y + h / 2 - 3, R - 8, y + h / 2 - 3);
        pdf.line(R - 8, y + h / 2 - 3, R - 8, y + h / 2 + 3);
        pdf.link(L, y, R - L, h, { url: url.href });
      }
      y += h;
      rule(L, y, R);
    });
  }
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p);
    rule(L, H - 43, R);
    write("RivalMap", L, H - 23, 10, ink, true);
    write(" /  " + doc.title, L + 50, H - 23, 9, muted);
    write(p + "   /   " + pages, R, H - 23, 10, blue, true, true);
  }
  return pdf;
}
