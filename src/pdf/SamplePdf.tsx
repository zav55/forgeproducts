// Preview PDF for the pitch, drawn in the browser with @react-pdf/renderer.
// Black and white, Inter. Every page carries "Sample made for @creator — not for sale".

import { Document, Font, Image, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";
import inter400 from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import inter500 from "@fontsource/inter/files/inter-latin-500-normal.woff?url";
import inter600 from "@fontsource/inter/files/inter-latin-600-normal.woff?url";
import inter700 from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import type { SampleContent } from "../lib/types";

Font.register({
  family: "Inter",
  fonts: [
    { src: inter400, fontWeight: 400 },
    { src: inter500, fontWeight: 500 },
    { src: inter600, fontWeight: 600 },
    { src: inter700, fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((w) => [w]);

const s = StyleSheet.create({
  page: { fontFamily: "Inter", fontSize: 10.5, lineHeight: 1.6, color: "#000", backgroundColor: "#fff", paddingTop: 64, paddingBottom: 72, paddingHorizontal: 60 },
  wmBand: { position: "absolute", top: 22, left: 60, right: 60, flexDirection: "row", justifyContent: "space-between", fontSize: 8, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase", color: "#000" },
  wmDiag: { position: "absolute", top: 380, left: -40, right: -40, textAlign: "center", fontSize: 40, fontWeight: 700, color: "#000", opacity: 0.045, transform: "rotate(-30deg)" },
  footer: { position: "absolute", bottom: 30, left: 60, right: 60, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: "#555", borderTopWidth: 0.5, borderTopColor: "#000", paddingTop: 8 },
  eyebrow: { fontSize: 8.5, fontWeight: 600, letterSpacing: 1.2, textTransform: "uppercase", color: "#555", marginBottom: 10 },
  h1: { fontSize: 26, fontWeight: 700, letterSpacing: -0.8, lineHeight: 1.15, marginBottom: 18 },
  h2: { fontSize: 13, fontWeight: 600, marginTop: 14, marginBottom: 6, letterSpacing: -0.2 },
  p: { marginBottom: 9, color: "#111" },
  ask: { fontWeight: 600, backgroundColor: "#000", color: "#fff" },
  tocRow: { flexDirection: "row", paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: "#bbb" },
  tocN: { width: 28, fontWeight: 700 },
  box: { borderWidth: 1, borderColor: "#000", borderRadius: 8, padding: 16, marginTop: 8 },
  line: { borderBottomWidth: 0.5, borderBottomColor: "#999", height: 22, marginBottom: 4 },
  // Cover
  cover: { fontFamily: "Inter", backgroundColor: "#fff", color: "#000", padding: 0 },
  coverImg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, objectFit: "cover" },
  coverPanel: { position: "absolute", left: 48, right: 48, bottom: 64, backgroundColor: "#fff", padding: 24, borderRadius: 6 },
  coverTitle: { fontSize: 34, fontWeight: 700, letterSpacing: -1.2, lineHeight: 1.08 },
  coverSub: { fontSize: 12, color: "#333", marginTop: 12, lineHeight: 1.45 },
  coverBy: { fontSize: 10, fontWeight: 600, marginTop: 20 },
  coverBand: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: "#000", color: "#fff", paddingVertical: 9, textAlign: "center", fontSize: 9, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase" },
});

/** Paragraphs, "## " subheadings, and [ASK CREATOR: …] shown to the creator as "[Your story here: …]". */
function Rich({ text }: { text: string }) {
  const blocks = String(text || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((b, i) =>
        b.startsWith("## ") ? (
          <Text key={i} style={s.h2}>{b.slice(3)}</Text>
        ) : (
          <Text key={i} style={s.p}>
            {b.split(/(\[ASK CREATOR:[^\]]*\])/g).map((part, j) =>
              part.startsWith("[ASK CREATOR:") ? <Text key={j} style={s.ask}> [Your story here:{part.slice(13)} </Text> : part)}
          </Text>
        ),
      )}
    </>
  );
}

function Frame({ mark, title }: { mark: string; title: string }) {
  return (
    <>
      <Text style={s.wmDiag} fixed>NOT FOR SALE · SAMPLE</Text>
      <View style={s.wmBand} fixed><Text>{mark}</Text><Text>Preview</Text></View>
      <View style={s.footer} fixed>
        <Text>{title}</Text>
        <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
      </View>
    </>
  );
}

export function SampleDoc({ c, handle, coverUrl }: { c: SampleContent; handle: string; coverUrl?: string | null }) {
  const mark = `Sample made for @${handle} — not for sale`;
  return (
    <Document title={`${c.title} (sample)`} author={`Sample for @${handle}`} subject={mark} creator="Forge Products" producer="Forge Products">
      <Page size="A4" style={s.cover}>
        {coverUrl ? <Image src={coverUrl} style={s.coverImg} /> : null}
        <Text style={s.coverBand}>{mark}</Text>
        <View style={s.coverPanel}>
          <Text style={s.coverTitle}>{c.title}</Text>
          <Text style={s.coverSub}>{c.subtitle}</Text>
          <Text style={s.coverBy}>@{handle}</Text>
        </View>
      </Page>

      <Page size="A4" style={s.page}>
        <Frame mark={mark} title={c.title} />
        <Text style={s.eyebrow}>Contents</Text>
        <Text style={s.h1}>What's inside</Text>
        {c.toc.map((t, i) => (
          <View key={i} style={s.tocRow} wrap={false}>
            <Text style={s.tocN}>{String(i + 1).padStart(2, "0")}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: 600 }}>{t.title}</Text>
              <Text style={{ color: "#555", fontSize: 9.5, marginTop: 2 }}>{t.summary}</Text>
            </View>
          </View>
        ))}
      </Page>

      <Page size="A4" style={s.page}>
        <Frame mark={mark} title={c.title} />
        <Text style={s.eyebrow}>Introduction</Text>
        <Text style={s.h1}>Before you start</Text>
        <Rich text={c.intro} />
      </Page>

      <Page size="A4" style={s.page}>
        <Frame mark={mark} title={c.title} />
        <Text style={s.eyebrow}>Chapter {c.chapter.number}</Text>
        <Text style={s.h1}>{c.chapter.title}</Text>
        <Rich text={c.chapter.body} />
        <View style={s.box} wrap={false}>
          <Text style={{ ...s.eyebrow, marginBottom: 6 }}>Worksheet</Text>
          <Text style={{ fontWeight: 600, fontSize: 12, marginBottom: 10 }}>{c.chapter.worksheet.title}</Text>
          {c.chapter.worksheet.prompts.map((q, i) => (
            <View key={i} style={{ marginBottom: 10 }}>
              <Text style={{ fontWeight: 500 }}>{i + 1}. {q}</Text>
              <View style={s.line} /><View style={s.line} />
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
}

export async function renderSamplePdf(c: SampleContent, handle: string, coverUrl?: string | null): Promise<Blob> {
  return pdf(<SampleDoc c={c} handle={handle} coverUrl={coverUrl} />).toBlob();
}
