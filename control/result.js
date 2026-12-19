"use strict";

function makeReportPages(lines) {
  const width = 1190;
  const height = 1684;
  const margin = 96;
  const bottom = height - 108;
  const pages = [];
  let canvas, ctx, y;

  function newPage() {
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.textBaseline = "top";
    y = margin;
    pages.push(canvas);
  }

  function wrap(text, maxWidth) {
    const wrapped = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const proposed = line ? line + " " + word : word;
      if (ctx.measureText(proposed).width <= maxWidth) { line = proposed; continue; }
      if (line) wrapped.push(line);
      line = "";
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > maxWidth) {
          wrapped.push(line);
          line = "";
        }
        line += ch;
      }
    }
    if (line) wrapped.push(line);
    return wrapped;
  }

  newPage();
  lines.forEach((value, index) => {
    const heading = index === 0;
    const subhead = /^(?:№ |Ошибки|Исправленные ошибки|Все задания)/.test(value);
    const font = heading ? "bold 38px Arial, sans-serif" : (subhead ? "bold 26px Arial, sans-serif" : "26px Arial, sans-serif");
    const step = heading ? 52 : 37;
    if (!value) { y += 14; return; }
    ctx.font = font;
    const rows = wrap(value, width - margin * 2);
    if (subhead && y + (rows.length + 1) * step > bottom) newPage();
    for (const row of rows) {
      if (y + step > bottom) newPage();
      ctx.font = font;
      ctx.fillStyle = heading ? "#086654" : "#172a2d";
      ctx.fillText(row, margin, y);
      y += step;
    }
  });

  return pages.map((page, index) => {
    const context = page.getContext("2d");
    context.font = "21px Arial, sans-serif";
    context.fillStyle = "#48615c";
    context.textAlign = "right";
    context.fillText((index + 1) + " / " + pages.length, width - margin, height - 72);
    const encoded = page.toDataURL("image/jpeg", .91).split(",")[1];
    return {width, height, image: Uint8Array.from(atob(encoded), char => char.charCodeAt(0))};
  });
}

function reportPdf(pages) {
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [0];
  let length = 0;
  function append(value) {
    const bytes = typeof value === "string" ? encoder.encode(value) : value;
    parts.push(bytes);
    length += bytes.length;
  }
  function object(id, body, stream) {
    offsets[id] = length;
    append(id + " 0 obj\n" + body + "\n");
    if (stream) {
      append("stream\n");
      append(stream);
      append("\nendstream\n");
    }
    append("endobj\n");
  }

  append("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, "<< /Type /Pages /Count " + pages.length + " /Kids [" +
    pages.map((_, i) => (3 + 3*i) + " 0 R").join(" ") + "] >>");
  pages.forEach(({width, height, image}, i) => {
    const id = 3 + 3*i;
    object(id, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] " +
      "/Resources << /XObject << /Report " + (id+1) + " 0 R >> >> /Contents " + (id+2) + " 0 R >>");
    object(id+1, "<< /Type /XObject /Subtype /Image /Width " + width + " /Height " + height +
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + image.length + " >>", image);
    const content = "q 595 0 0 842 0 0 cm /Report Do Q";
    object(id+2, "<< /Length " + content.length + " >>", content);
  });
  const xref = length;
  append("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  offsets.slice(1).forEach(offset => append(String(offset).padStart(10, "0") + " 00000 n \n"));
  append("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
  return new Blob(parts, {type: "application/pdf"});
}

function downloadResult(filename, lines) {
  const url = URL.createObjectURL(reportPdf(makeReportPages(lines)));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const studentNameKey = "ege2027-student-name";

function setupStudentName(input) {
  try { input.value = localStorage.getItem(studentNameKey) || ""; } catch {}
  input.addEventListener("input", () => {
    try { localStorage.setItem(studentNameKey, input.value); } catch {}
  });
}

function studentReportLines(input, finishedAt) {
  const name = input.value.trim().replace(/\s+/g, " ");
  const date = finishedAt && Number.isFinite(Date.parse(finishedAt))
    ? new Intl.DateTimeFormat("ru-RU", {dateStyle: "long"}).format(new Date(finishedAt))
    : "не сохранена";
  return ["Ученик — " + (name || "имя не указано"), "Дата выполнения — " + date];
}

function setExplanationVisibility(button, panel, open) {
  panel.hidden = !open;
  button.setAttribute("aria-expanded", String(open));
  button.textContent = open ? "Скрыть объяснения" : "Показать объяснения";
}

function countAttempts(mode, answer, removed, done) {
  return mode === "exam" ? Number(Boolean(answer.trim())) : removed.length + Number(done);
}

function formatElapsed(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
}

function createVariantTimer(storageKey, output) {
  let records = {};
  try { records = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
  let key;
  let activeSince = null;

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(records)); } catch {}
  }

  function tick() {
    if (!key) return;
    if (activeSince !== null) {
      const now = performance.now();
      records[key].elapsed += Math.max(0, now - activeSince);
      activeSince = now;
      save();
    }
    output.textContent = records[key] ? formatElapsed(records[key].elapsed) : "—";
  }

  function pause() {
    tick();
    activeSince = null;
  }

  function resume() {
    if (key && records[key] && !records[key].finished && !document.hidden && activeSince === null) {
      activeSince = performance.now();
    }
  }

  document.addEventListener("visibilitychange", () => document.hidden ? pause() : resume());
  window.addEventListener("pagehide", pause);
  window.addEventListener("pageshow", resume);
  setInterval(tick, 1000);

  return {
    select(nextKey, alreadyFinished) {
      if (key !== nextKey) {
        pause();
        key = nextKey;
      }
      if (!alreadyFinished && !records[key]) records[key] = {elapsed: 0, finished: false};
      if (alreadyFinished && records[key]) {
        pause();
        records[key].finished = true;
        save();
      } else {
        resume();
      }
      tick();
    },
    finish() {
      pause();
      if (records[key]) {
        records[key].finished = true;
        save();
      }
    },
    reportLine() {
      return "Время выполнения — " + (records[key] ? formatElapsed(records[key].elapsed) : "не сохранено");
    }
  };
}
