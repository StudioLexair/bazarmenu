#!/usr/bin/env python3
"""Genera los PDF de Studio Lexair en dos versiones: oscura y clara.

Fuente de textos: src/content.ts (exportado a JSON con esbuild), para que el PDF y la
web digan exactamente lo mismo. Salida: public/docs/<doc>-<tema>.pdf

Uso:
  npx esbuild src/content.ts --format=esm --outfile=/tmp/content.mjs
  node -e "import('/tmp/content.mjs').then(m=>require('fs').writeFileSync('/tmp/content.json',JSON.stringify(m)))"
  python3 scripts/build-pdfs.py /tmp/content.json public/docs
"""
import json
import os
import sys

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    KeepTogether, ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle,
)

THEMES = {
    "oscuro": dict(bg="#061629", text="#e8f1fb", muted="#9fb3c9", accent="#12bdf4",
                   card="#0b1f3a", line="#1b3a5c", head="#0c2a55"),
    "claro": dict(bg="#ffffff", text="#0b1120", muted="#4b5b6e", accent="#0868d7",
                  card="#f2f7fc", line="#c9d9ea", head="#dbe9f8"),
}


def make_styles(t):
    text, muted, accent = colors.HexColor(t["text"]), colors.HexColor(t["muted"]), colors.HexColor(t["accent"])
    return {
        "brand": ParagraphStyle("brand", fontName="Helvetica-Bold", fontSize=9, textColor=accent, leading=12, spaceAfter=2),
        "title": ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=22, textColor=text, leading=27, spaceAfter=4),
        "lead": ParagraphStyle("lead", fontName="Helvetica", fontSize=10.5, textColor=muted, leading=15, spaceAfter=10),
        "h2": ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=13.5, textColor=accent, leading=18, spaceBefore=12, spaceAfter=6),
        "p": ParagraphStyle("p", fontName="Helvetica", fontSize=9.5, textColor=text, leading=14, alignment=TA_LEFT, spaceAfter=4),
        "cell": ParagraphStyle("cell", fontName="Helvetica", fontSize=8.5, textColor=text, leading=11.5),
        "cellh": ParagraphStyle("cellh", fontName="Helvetica-Bold", fontSize=8.5, textColor=text, leading=11.5),
        "small": ParagraphStyle("small", fontName="Helvetica", fontSize=8, textColor=muted, leading=11),
    }


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def bullets(items, st, t):
    return ListFlowable(
        [ListItem(Paragraph(esc(i), st["p"]), leftIndent=10, value="circle") for i in items],
        bulletType="bullet", start="•", leftIndent=12, bulletColor=colors.HexColor(t["accent"]),
    )


def table(rows, widths, st, t, header=True):
    data = []
    for r_i, row in enumerate(rows):
        style = st["cellh"] if (header and r_i == 0) else st["cell"]
        data.append([Paragraph(esc(c), style) for c in row])
    tbl = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    cmds = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor(t["line"])),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6),
    ]
    if header:
        cmds.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(t["head"])))
    tbl.setStyle(TableStyle(cmds))
    return tbl


def cover(title, subtitle, code, st):
    return [
        Paragraph(f"STUDIO LEXAIR · {esc(code)}", st["brand"]),
        Paragraph(esc(title), st["title"]),
        Paragraph(esc(subtitle), st["lead"]),
    ]


def build_comparacion(c, st, t, W):
    story = cover("Comparación de planes", "Las dos opciones, línea por línea. El precio depende de las características que necesitas y se confirma por escrito antes de empezar.", "DOCUMENTO 03", st)
    story.append(Paragraph("La base: lo que ven tus clientes", st["h2"]))
    story.append(table([["Función", "Plan Básico / Digital", "Plan Premium / Sistema Completo"]] +
                       [[r["feature"], r["basico"], r["premium"]] for r in c["COMPARISON_PUBLIC"]],
                       [W * 0.36, W * 0.30, W * 0.34], st, t))
    story.append(Paragraph("La gestión: lo que usas tú", st["h2"]))
    story.append(table([["Función", "Plan Básico / Digital", "Plan Premium / Sistema Completo"]] +
                       [[r["feature"], r["basico"], r["premium"]] for r in c["COMPARISON_MANAGEMENT"]],
                       [W * 0.36, W * 0.30, W * 0.34], st, t))
    story.append(Paragraph("Condiciones de cada plan", st["h2"]))
    story.append(table([["Condición", "Plan Básico / Digital", "Plan Premium / Sistema Completo"]] +
                       [[r["feature"], r["basico"], r["premium"]] for r in c["COMPARISON_CONDITIONS"]],
                       [W * 0.36, W * 0.30, W * 0.34], st, t))
    story.append(Paragraph("Inversión y renovación", st["h2"]))
    story.append(Paragraph("El precio depende mucho de las características que necesitas. Se confirma por escrito antes de empezar; no hay cifras fijas en este documento.", st["p"]))
    story.append(Paragraph("Los planes se renuevan mensual o anualmente, a tu elección. No es un pago único: la renovación mantiene el soporte y las actualizaciones del sistema.", st["p"]))
    story.append(Paragraph("Forma de pago en cualquier plan: 40 % al confirmar, 40 % al aprobar la revisión y 20 % en la entrega. Cada pago se acompaña de un recibo firmado.", st["p"]))
    story.append(Paragraph("Cómo elegir", st["h2"]))
    story.append(bullets([
        "Plan Básico: si lo que necesitas es mostrar tu negocio y recibir contactos.",
        "Plan Premium: si necesitas guardar información, administrar pedidos o citas y tener varios usuarios.",
        "Pasar de Básico a Premium se cotiza según el alcance.",
    ], st, t))
    return story


def build_fases(c, st, t, W):
    story = cover("Fases del proyecto", "Cada fase termina con una aprobación tuya. Ninguna fase avanza sin tu visto bueno.", "DOCUMENTO 04", st)
    for i, s in enumerate(c["PROCESS_STEPS"], start=1):
        block = [Paragraph(f"Fase {i} · {esc(s['title'])}", st["h2"]),
                 Paragraph(f"<b>Pago:</b> {esc(s['payment'])}", st["p"]),
                 Paragraph(f"<b>Qué recibes:</b> {esc(s['what'])}", st["p"]),
                 bullets(s["details"], st, t),
                 Paragraph(f"<b>Avanza cuando:</b> {esc(s['advancesWhen'])}", st["p"])]
        story.append(KeepTogether(block))
    return story


def build_alcance(c, st, t, W):
    story = cover("Alcance y condiciones", "Lo que se incluye, lo que no, cómo se piden cambios y qué pasa si el proyecto se cancela. Escrito en lenguaje claro.", "DOCUMENTO 05", st)
    story.append(Paragraph("Qué está siempre incluido", st["h2"]))
    story.append(bullets(c["INCLUDED_ALWAYS"], st, t))
    story.append(Paragraph("Qué nunca está incluido sin cotización aparte", st["h2"]))
    story.append(bullets(c["NEVER_INCLUDED"], st, t))
    story.append(Paragraph("Cambios durante el proyecto", st["h2"]))
    story.append(table([["Tipo", "Costo", "Ejemplos"]] +
                       [[r["type"], r["cost"], r["examples"]] for r in c["CHANGE_TYPES"]],
                       [W * 0.22, W * 0.26, W * 0.52], st, t))
    story.append(Paragraph("Material que debes entregar", st["h2"]))
    story.append(bullets(c["CLIENT_MATERIAL"], st, t))
    story.append(Paragraph("De quién es cada cosa", st["h2"]))
    story.append(Paragraph("Hasta el pago final, el código es propiedad de Studio Lexair. Al pago final, el sistema completo, el código fuente, la base de datos, las imágenes y todas las cuentas y contraseñas pasan a tu nombre.", st["p"]))
    story.append(Paragraph("Pagos y garantía", st["h2"]))
    story.append(Paragraph("Los pagos son 40 % al confirmar, 40 % al aprobar la revisión y 20 % en la entrega. Durante el período de soporte fijado en tu acuerdo se corrigen sin costo los errores del sistema.", st["p"]))
    story.append(Paragraph("Cancelación", st["h2"]))
    story.append(Paragraph("Si el proyecto se cancela, en cualquier fase, no hay devolución de los pagos realizados. Se entrega el trabajo hecho hasta ese punto, funcionando y con sus claves.", st["p"]))
    story.append(table([["Quién cancela", "Resultado"]] +
                       [[r["who"], r["result"]] for r in c["CANCELLATION"]],
                       [W * 0.36, W * 0.64], st, t))
    return story


DOCS = {
    "comparacion": ("Comparación de planes", build_comparacion),
    "fases": ("Fases del proyecto", build_fases),
    "alcance-condiciones": ("Alcance y condiciones", build_alcance),
}


def render(doc_id, c, theme, out_dir, site):
    t = THEMES[theme]
    st = make_styles(t)
    path = os.path.join(out_dir, f"{doc_id}-{theme}.pdf")
    title, builder = DOCS[doc_id]
    margin = 18 * mm
    doc = SimpleDocTemplate(path, pagesize=A4, leftMargin=margin, rightMargin=margin,
                            topMargin=margin, bottomMargin=margin + 4 * mm,
                            title=f"Studio Lexair · {title}", author="Studio Lexair",
                            subject=f"{title} ({theme})")
    W = A4[0] - 2 * margin
    story = builder(c, st, t, W)
    story.append(Spacer(1, 10))
    story.append(Paragraph(f"WhatsApp +53 52678747 · {esc(site)} · Respuesta el mismo día o al siguiente.", st["small"]))

    def paint(canvas, _doc):
        canvas.saveState()
        canvas.setFillColor(colors.HexColor(t["bg"]))
        canvas.rect(0, 0, A4[0], A4[1], stroke=0, fill=1)
        canvas.setFillColor(colors.HexColor(t["accent"]))
        canvas.rect(margin, A4[1] - margin + 6 * mm, 18 * mm, 1.2, stroke=0, fill=1)
        canvas.setFillColor(colors.HexColor(t["muted"]))
        canvas.setFont("Helvetica", 7.5)
        canvas.drawString(margin, margin - 4 * mm, f"Studio Lexair · {title} · {theme}")
        canvas.drawRightString(A4[0] - margin, margin - 4 * mm, f"Página {_doc.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=paint, onLaterPages=paint)
    return path


def main():
    content_path = sys.argv[1] if len(sys.argv) > 1 else "/tmp/content.json"
    out_dir = sys.argv[2] if len(sys.argv) > 2 else "public/docs"
    os.makedirs(out_dir, exist_ok=True)
    with open(content_path, encoding="utf-8") as f:
        c = json.load(f)
    site = c["BRAND"]["siteUrl"].replace("https://", "")
    for doc_id in DOCS:
        for theme in THEMES:
            p = render(doc_id, c, theme, out_dir, site)
            print("ok", p, os.path.getsize(p))


if __name__ == "__main__":
    main()
