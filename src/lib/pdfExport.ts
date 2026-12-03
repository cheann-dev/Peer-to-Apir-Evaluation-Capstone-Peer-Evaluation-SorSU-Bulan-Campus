import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CriterionId, Team, Term } from '../types';
import { CRITERIA, SCALE } from './peer';
import type { ResultRow } from './stats';

export interface TeamSummarySnapshot {
  totalEvaluations: number;
  perCriterion: Record<CriterionId, number | null>;
  overall: number | null;
}

export interface CompletionSnapshot {
  given: number;
  expected: number;
  percent: number;
}

export interface ExportTeamSummaryPdfParams {
  team: Team;
  term: Term;
  adviserName: string;
  rows: ResultRow[];
  summary: TeamSummarySnapshot;
  completion: CompletionSnapshot;
  generatedAt?: Date;
}

const fmtScore = (n: number | null): string => (n === null ? '—' : n.toFixed(1));

/**
 * Pure builder for the summary table headers, student rows, and team average footer row.
 * Exported separately so table formatting can be unit-tested independently of PDF rendering.
 */
export function buildSummaryTableData(rows: ResultRow[], summary: TeamSummarySnapshot) {
  const head = [
    ['Student', 'Project Role', ...CRITERIA.map((c) => c.label), 'Overall', 'Received'],
  ];

  const body = rows.map((r) => [
    r.member.studentId ? `${r.member.name}\n(${r.member.studentId})` : r.member.name,
    r.member.projectRole,
    ...CRITERIA.map((c) => fmtScore(r.perCriterion[c.id])),
    fmtScore(r.overall),
    String(r.received.length),
  ]);

  const foot = [
    [
      'Team Average',
      `${rows.length} member${rows.length === 1 ? '' : 's'}`,
      ...CRITERIA.map((c) => fmtScore(summary.perCriterion[c.id])),
      fmtScore(summary.overall),
      String(summary.totalEvaluations),
    ],
  ];

  return { head, body, foot };
}

async function loadLogoDataUrl(src: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 128;
        canvas.height = img.naturalHeight || 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates and downloads a formal A4 landscape PDF summary of a capstone team's evaluation table.
 */
export async function exportTeamSummaryPdf({
  team,
  term,
  adviserName,
  rows,
  summary,
  completion,
  generatedAt = new Date(),
}: ExportTeamSummaryPdfParams): Promise<string> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;

  // SorSU Maroon top institutional banner
  doc.setFillColor(129, 5, 4);
  doc.rect(0, 0, pageWidth, 68, 'F');

  const logoDataUrl = await loadLogoDataUrl('/sorsu.png');
  const titleOffsetX = logoDataUrl ? marginX + 46 : marginX;
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.circle(marginX + 18, 34, 20, 'F');
    doc.addImage(logoDataUrl, 'PNG', marginX + 1, 17, 34, 34);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('PeerCheck — Team Evaluation Summary Report', titleOffsetX, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Sorsogon State University · CICT Bulan Campus · IT Capstone Peer Evaluation', titleOffsetX, 48);

  doc.setFontSize(9);
  doc.text(`Period: ${term}`, pageWidth - marginX, 30, { align: 'right' });
  doc.text(`Generated: ${generatedAt.toLocaleDateString()}`, pageWidth - marginX, 46, { align: 'right' });

  // Team metadata block
  doc.setFillColor(248, 247, 247);
  doc.setDrawColor(229, 220, 222);
  doc.roundedRect(marginX, 84, pageWidth - marginX * 2, 56, 6, 6, 'FD');

  doc.setTextColor(92, 79, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TEAM & PROJECT', marginX + 14, 101);
  doc.text('ADVISER', marginX + 360, 101);
  doc.text('SUBMISSION PROGRESS', marginX + 575, 101);

  doc.setTextColor(28, 18, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`${team.name} (${team.code})`, marginX + 14, 117);
  doc.text(adviserName || 'Capstone Adviser', marginX + 360, 117);
  doc.text(
    `${completion.given} / ${completion.expected} submitted (${completion.percent}%)`,
    marginX + 575,
    117,
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(92, 79, 82);
  const projectLine = doc.splitTextToSize(team.project, 330)[0] ?? team.project;
  doc.text(projectLine, marginX + 14, 131);
  doc.text(`Total evaluations recorded: ${summary.totalEvaluations}`, marginX + 575, 131);

  const { head, body, foot } = buildSummaryTableData(rows, summary);

  autoTable(doc, {
    startY: 156,
    head,
    body,
    foot,
    showFoot: 'lastPage',
    margin: { left: marginX, right: marginX, bottom: 52 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: { top: 6, right: 6, bottom: 6, left: 6 },
      textColor: [28, 18, 20],
      lineColor: [229, 220, 222],
      lineWidth: 0.6,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [129, 5, 4],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'right',
    },
    footStyles: {
      fillColor: [243, 239, 240],
      textColor: [28, 18, 20],
      fontStyle: 'bold',
      halign: 'right',
    },
    alternateRowStyles: {
      fillColor: [251, 249, 249],
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 145 },
      1: { halign: 'left', cellWidth: 105 },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
      9: { halign: 'right' },
    },
    didParseCell: (data) => {
      if ((data.section === 'head' || data.section === 'foot') && data.column.index <= 1) {
        data.cell.styles.halign = 'left';
      }
      if (data.section === 'body' && data.column.index === 8) {
        const raw = Number(data.cell.text[0]);
        if (!Number.isNaN(raw)) {
          if (raw >= 4) data.cell.styles.textColor = [21, 128, 61];
          else if (raw >= 3) data.cell.styles.textColor = [15, 118, 110];
          else data.cell.styles.textColor = [180, 83, 9];
        }
      }
    },
    didDrawPage: (data) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(92, 79, 82);
      const scaleText = `Rating scale: ${SCALE.map((s) => `${s.value} = ${s.label}`).join('  |  ')}`;
      doc.text(scaleText, marginX, pageHeight - 28);
      doc.text(
        `Page ${data.pageNumber} of ${doc.getNumberOfPages()}`,
        pageWidth - marginX,
        pageHeight - 28,
        { align: 'right' },
      );
    },
  });

  const filename = `${team.code}_${term}_evaluation_summary.pdf`;
  doc.save(filename);
  return filename;
}
