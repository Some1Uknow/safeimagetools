from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
)


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "archive/seo-2026-10/ACTION-PLAN.md"
OUTPUT = SOURCE.with_suffix(".pdf")


def page_decor(canvas, doc):
    canvas.saveState()
    width, height = A4
    canvas.setFillColor(colors.HexColor("#1f2937"))
    canvas.setFont("Helvetica", 8)
    canvas.drawString(18 * mm, 11 * mm, "SafeImageTools SEO Action Plan")
    canvas.setFillColor(colors.HexColor("#6b7280"))
    canvas.drawRightString(width - 18 * mm, 11 * mm, f"Page {doc.page}")
    canvas.setStrokeColor(colors.HexColor("#e5e7eb"))
    canvas.line(18 * mm, 15 * mm, width - 18 * mm, 15 * mm)
    canvas.restoreState()


def build_pdf():
    styles = getSampleStyleSheet()
    title = ParagraphStyle(
        "TitleCustom",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=25,
        leading=31,
        textColor=colors.HexColor("#111827"),
        alignment=TA_CENTER,
        spaceAfter=8 * mm,
    )
    h2 = ParagraphStyle(
        "H2Custom",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=20,
        textColor=colors.HexColor("#111827"),
        spaceBefore=6 * mm,
        spaceAfter=3 * mm,
        keepWithNext=True,
    )
    body = ParagraphStyle(
        "BodyCustom",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=10.3,
        leading=15.2,
        textColor=colors.HexColor("#374151"),
        spaceAfter=2.5 * mm,
    )
    numbered = ParagraphStyle(
        "NumberedCustom",
        parent=body,
        leftIndent=7 * mm,
        firstLineIndent=-5 * mm,
        bulletIndent=0,
        spaceAfter=2.2 * mm,
    )
    bullet = ParagraphStyle(
        "BulletCustom",
        parent=body,
        leftIndent=7 * mm,
        firstLineIndent=-4 * mm,
        bulletIndent=1 * mm,
        spaceAfter=2 * mm,
    )
    outcome = ParagraphStyle(
        "OutcomeCustom",
        parent=body,
        borderColor=colors.HexColor("#d1fae5"),
        borderWidth=0.8,
        borderPadding=8,
        backColor=colors.HexColor("#ecfdf5"),
        textColor=colors.HexColor("#065f46"),
        spaceBefore=2 * mm,
        spaceAfter=4 * mm,
    )

    story = []
    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    for line in lines:
        text = line.strip()
        if not text:
            story.append(Spacer(1, 1.5 * mm))
        elif text.startswith("# "):
            story.append(Spacer(1, 16 * mm))
            story.append(Paragraph(escape(text[2:]), title))
            story.append(Paragraph("Prioritized implementation roadmap", ParagraphStyle(
                "Subtitle", parent=body, alignment=TA_CENTER,
                textColor=colors.HexColor("#6b7280"), fontSize=11.5,
            )))
            story.append(Spacer(1, 10 * mm))
        elif text.startswith("## "):
            story.append(Paragraph(escape(text[3:]), h2))
        elif text.startswith("Expected outcome:"):
            label, value = text.split(":", 1)
            story.append(Paragraph(f"<b>{escape(label)}:</b>{escape(value)}", outcome))
        elif text[0].isdigit() and ". " in text:
            number, value = text.split(". ", 1)
            story.append(Paragraph(f"<b>{escape(number)}.</b>&nbsp;&nbsp;{escape(value)}", numbered))
        elif text.startswith("- "):
            story.append(Paragraph(f"•&nbsp;&nbsp;{escape(text[2:])}", bullet))
        else:
            story.append(Paragraph(escape(text), body))

    doc = SimpleDocTemplate(
        str(OUTPUT),
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=22 * mm,
        title="SafeImageTools SEO Action Plan",
        author="OpenAI Codex",
        subject="Prioritized SEO implementation plan",
    )
    doc.build(story, onFirstPage=page_decor, onLaterPages=page_decor)


if __name__ == "__main__":
    build_pdf()
