"use client";

import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";
import { stripMarkdown, type Fact } from "@/lib/committee";

const COLORS = {
  bg: "#FBF8F0",
  hairline: "#D8D2C2",
  text: "#1C1B18",
  muted: "#6B6558",
  invest: "#2F6B4F",
  pass: "#8A3B2B",
  watch: "#8A5A1E",
};

const DECISION_COLOR: Record<string, string> = {
  INVEST: COLORS.invest,
  PASS: COLORS.pass,
  WATCH: COLORS.watch,
};

const styles = StyleSheet.create({
  page: { backgroundColor: COLORS.bg, padding: 40, fontSize: 10, color: COLORS.text, fontFamily: "Helvetica" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottom: `1px solid ${COLORS.hairline}`,
    paddingBottom: 12,
    marginBottom: 18,
  },
  eyebrow: { fontSize: 8, letterSpacing: 1.5, color: COLORS.muted, textTransform: "uppercase", marginBottom: 4 },
  companyName: { fontSize: 20, fontFamily: "Times-Bold" },
  sectionLabel: { fontSize: 8, letterSpacing: 1, textTransform: "uppercase", marginBottom: 6 },
  section: { marginBottom: 16 },
  body: { fontSize: 10, lineHeight: 1.6 },
  flagRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  flag: {
    fontSize: 8,
    border: `1px solid ${COLORS.hairline}`,
    color: COLORS.watch,
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginRight: 6,
    marginBottom: 6,
  },
  factRow: { flexDirection: "row", marginBottom: 4 },
  factId: { fontSize: 9, fontFamily: "Courier-Bold", width: 34 },
  factText: { fontSize: 9, color: COLORS.muted, flex: 1 },
  sourceLink: { fontSize: 9, color: COLORS.muted, marginBottom: 3 },
  footer: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 8, color: COLORS.muted, textAlign: "center" },
  addendum: {
    marginBottom: 12,
    paddingLeft: 10,
    borderLeft: `2px solid ${COLORS.hairline}`,
  },
});

export type CaseFilePDFProps = {
  companyName: string;
  ticker?: string | null;
  decision: "INVEST" | "PASS" | "WATCH";
  confidence: number;
  thesis: string;
  plainSummary?: string;
  bullCase: string;
  bearCase: string;
  riskFlags: string[];
  catalysts: string[];
  factSheet: Fact[];
  sources: { title: string; url: string }[];
  challenges?: {
    objection: string;
    revisedDecision: string;
    revisedThesis: string;
    revisedConfidence: number;
  }[];
  generatedAt?: string;
};

function stampStyle(color: string) {
  return {
    border: `2px solid ${color}`,
    color,
    fontSize: 13,
    fontFamily: "Helvetica-Bold",
    paddingVertical: 4,
    paddingHorizontal: 14,
    letterSpacing: 1,
  } as const;
}

export function CaseFilePDF(props: CaseFilePDFProps) {
  const stampColor = DECISION_COLOR[props.decision] ?? COLORS.watch;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>Confidential Case File</Text>
            <Text style={styles.companyName}>
              {props.companyName}
              {props.ticker ? ` (${props.ticker})` : ""}
            </Text>
          </View>
          <Text style={stampStyle(stampColor)}>{props.decision}</Text>
        </View>

        {props.plainSummary ? (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: stampColor }]}>The short version</Text>
            <Text style={styles.body}>{props.plainSummary}</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: COLORS.muted }]}>
            Committee verdict &middot; {props.confidence}% confidence
          </Text>
          <Text style={styles.body}>{props.thesis}</Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: COLORS.invest }]}>Bull case</Text>
          <Text style={styles.body}>{props.bullCase}</Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: COLORS.pass }]}>Bear case</Text>
          <Text style={styles.body}>{props.bearCase}</Text>
        </View>

        {props.riskFlags.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: COLORS.watch }]}>Risk flags</Text>
            <View style={styles.flagRow}>
              {props.riskFlags.map((f, i) => (
                <Text key={i} style={styles.flag}>{f}</Text>
              ))}
            </View>
          </View>
        )}

        {props.catalysts.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: COLORS.muted }]}>Catalysts to watch</Text>
            {props.catalysts.map((c, i) => (
              <Text key={i} style={styles.body}>- {c}</Text>
            ))}
          </View>
        )}

        {props.challenges && props.challenges.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: COLORS.muted }]}>Committee addenda</Text>
            {props.challenges.map((c, i) => (
              <View key={i} style={styles.addendum}>
                <Text style={[styles.body, { fontFamily: "Helvetica-Oblique", marginBottom: 3 }]}>
                  Objection: {c.objection}
                </Text>
                <Text style={styles.body}>
                  {c.revisedDecision} ({c.revisedConfidence}% confidence) — {c.revisedThesis}
                </Text>
              </View>
            ))}
          </View>
        )}

        {props.factSheet.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: COLORS.muted }]}>
              Fact sheet ({props.factSheet.length} verified facts)
            </Text>
            {props.factSheet.map((f) => (
              <View key={f.id} style={styles.factRow}>
                <Text style={styles.factId}>[{f.id}]</Text>
                <Text style={styles.factText}>
                  {f.statement} ({f.source})
                </Text>
              </View>
            ))}
          </View>
        )}

        {props.sources.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: COLORS.muted }]}>Sources</Text>
            {props.sources.slice(0, 12).map((s, i) => (
              <Text key={i} style={styles.sourceLink}>{s.title}</Text>
            ))}
          </View>
        )}

        <Text style={styles.footer} fixed>
          Generated by Ledger — AI Investment Committee. Not investment advice.
          {props.generatedAt ? ` Generated ${props.generatedAt}.` : ""}
        </Text>
      </Page>
    </Document>
  );
}

export async function downloadCaseFilePDF(props: CaseFilePDFProps) {
  const clean = {
    ...props,
    thesis: stripMarkdown(props.thesis),
    plainSummary: props.plainSummary && stripMarkdown(props.plainSummary),
    bullCase: stripMarkdown(props.bullCase),
    bearCase: stripMarkdown(props.bearCase),
  };
  const blob = await pdf(<CaseFilePDF {...clean} />).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${props.companyName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-case-file.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
