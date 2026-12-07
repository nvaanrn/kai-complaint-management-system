import React from "react";
import { Document, Page, Text, View, StyleSheet, Image as PdfImage } from "@react-pdf/renderer";
import { DOCUMENT_HEADER } from "@/config/documentTemplate";
import { PicStatusReportData } from "@/lib/picReport";

const styles = StyleSheet.create({
  page: {
    paddingTop: 22,
    paddingBottom: 22,
    paddingHorizontal: 26,
    fontSize: 7.5,
    fontFamily: "Helvetica",
    color: "#000000",
    backgroundColor: "#ffffff",
  },

  // 1. KOP / HEADER PATEN KAI 3-BAGIAN (proporsi 2/12, 7/12, 3/12 seperti pratinjau)
  headerBox: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#000000",
    flexDirection: "row",
    marginBottom: 8,
  },
  headerLeft: {
    width: "16.67%",
    flexShrink: 0,
    flexGrow: 0,
    borderRightWidth: 1,
    borderRightColor: "#000000",
    flexDirection: "column",
  },
  logoContainer: {
    minHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  // Rasio asli kai-logo.png adalah 640x350 (1.829:1) agar logo tidak gepeng.
  logoImage: {
    width: 64,
    height: 35,
    objectFit: "contain",
  },
  terbatasContainer: {
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  terbatasBox: {
    borderWidth: 1,
    borderColor: "#eab308",
    backgroundColor: "#fefce8",
    paddingVertical: 2.5,
    paddingHorizontal: 6,
    width: "100%",
    alignItems: "center",
  },
  terbatasText: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: "#ca8a04",
    letterSpacing: 1,
  },
  headerCenter: {
    width: "58.33%",
    flexShrink: 0,
    flexGrow: 0,
    borderRightWidth: 1,
    borderRightColor: "#000000",
    flexDirection: "column",
  },
  headerCenterTop: {
    borderBottomWidth: 1,
    borderBottomColor: "#000000",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  companyName: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    textAlign: "center",
  },
  companyDivision: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    textAlign: "center",
    marginTop: 2,
  },
  headerCenterBottom: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
  },
  documentTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    textAlign: "center",
  },
  headerRight: {
    width: "25%",
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: "column",
  },
  metaRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#000000",
    flex: 1,
  },
  metaRowLast: {
    flexDirection: "row",
    flex: 1,
  },
  metaLabel: {
    width: "40%",
    flexShrink: 0,
    flexGrow: 0,
    fontSize: 7,
    borderRightWidth: 1,
    borderRightColor: "#000000",
    paddingVertical: 3,
    paddingHorizontal: 5,
    justifyContent: "center",
  },
  metaValue: {
    width: "60%",
    flexShrink: 0,
    flexGrow: 0,
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
    paddingVertical: 3,
    paddingHorizontal: 5,
    justifyContent: "center",
  },

  // 2. IDENTITAS PIC & RINGKASAN (proporsi 5/12 dan 7/12 seperti pratinjau)
  infoBar: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#000000",
    flexDirection: "row",
    marginBottom: 8,
    backgroundColor: "#f8fafc",
  },
  infoLeft: {
    width: "41.67%",
    flexShrink: 0,
    flexGrow: 0,
    padding: 6,
    borderRightWidth: 1,
    borderRightColor: "#000000",
    fontSize: 7.5,
    justifyContent: "center",
  },
  infoLine: {
    marginBottom: 2,
  },
  infoRight: {
    width: "58.33%",
    flexShrink: 0,
    flexGrow: 0,
    padding: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statCard: {
    width: "23.5%",
    borderWidth: 0.75,
    borderColor: "#cbd5e1",
    borderRadius: 3,
    paddingVertical: 4,
    paddingHorizontal: 4,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  statCardOnTime: {
    borderColor: "#6ee7b7",
    backgroundColor: "#ecfdf5",
  },
  statCardOverdue: {
    borderColor: "#fb7185",
    backgroundColor: "#fff1f2",
  },
  statLabel: {
    fontSize: 6.2,
    color: "#475569",
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    marginBottom: 2,
  },
  statValue: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: "#000000",
  },

  // 3. TABEL LAPORAN (7 kolom = 100%, semua th & td flexShrink: 0, flexGrow: 0)
  table: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#000000",
    marginBottom: 12,
  },
  tableHeader: {
    width: "100%",
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#000000",
    backgroundColor: "#f1f5f9",
  },
  tableRow: {
    width: "100%",
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: "#000000",
    minHeight: 28,
    backgroundColor: "#ffffff",
  },
  tableRowOverdue: {
    backgroundColor: "#fff1f2",
  },
  th: {
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderRightWidth: 0.75,
    borderRightColor: "#000000",
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
    flexGrow: 0,
  },
  thText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.2,
    textAlign: "center",
    color: "#000000",
  },
  td: {
    paddingVertical: 5,
    paddingHorizontal: 5,
    fontSize: 7,
    lineHeight: 1.35,
    borderRightWidth: 0.75,
    borderRightColor: "#000000",
    flexShrink: 0,
    flexGrow: 0,
  },
  lastCol: {
    borderRightWidth: 0,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
  },
  subText: {
    fontSize: 6.3,
    color: "#334155",
    marginTop: 1.5,
  },
  actionBlock: {
    marginTop: 3,
    paddingTop: 3,
    borderTopWidth: 0.5,
    borderTopColor: "#cbd5e1",
    fontSize: 6.5,
  },
  statusPill: {
    borderWidth: 0.75,
    borderColor: "#94a3b8",
    backgroundColor: "#ffffff",
    borderRadius: 3,
    paddingVertical: 2,
    paddingHorizontal: 5,
    alignSelf: "center",
  },
  statusPillText: {
    fontSize: 6.2,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    textAlign: "center",
    color: "#0f172a",
  },
  overduePill: {
    borderWidth: 0.75,
    borderColor: "#e11d48",
    backgroundColor: "#ffe4e6",
    borderRadius: 3,
    paddingVertical: 2,
    paddingHorizontal: 5,
    alignSelf: "center",
  },
  overduePillText: {
    color: "#9f1239",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.5,
    textAlign: "center",
  },
  overdueDuration: {
    color: "#9f1239",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.6,
    textAlign: "center",
    marginTop: 3,
  },
  onTimePill: {
    borderWidth: 0.75,
    borderColor: "#059669",
    backgroundColor: "#ecfdf5",
    borderRadius: 3,
    paddingVertical: 2,
    paddingHorizontal: 5,
    alignSelf: "center",
  },
  onTimePillText: {
    color: "#065f46",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.5,
    textAlign: "center",
  },

  // 4. TANDA TANGAN PIC
  signatureSection: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 6,
  },
  signatureBox: {
    width: "30%",
    textAlign: "center",
  },
  signatureRole: {
    fontSize: 7.5,
    color: "#334155",
    marginBottom: 2,
  },
  signatureSubRole: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    marginBottom: 34,
  },
  signatureName: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    textDecoration: "underline",
  },
  signatureMeta: {
    fontSize: 6.8,
    color: "#334155",
    marginTop: 2,
  },
});

interface PicReportPdfProps {
  report: PicStatusReportData;
  logoUrl?: string;
}

export function PicReportPdf({ report, logoUrl }: PicReportPdfProps) {
  const docDate = report.generatedAtLabel.split(",")[0] || report.generatedAtLabel;
  const cols = {
    no: "4%",
    num: "12%",
    cust: "15%",
    desc: "26%",
    status: "12%",
    sla: "15%",
    late: "16%",
  };

  return (
    <Document>
      <Page size="A4" orientation="landscape" style={styles.page}>
        {/* Kop Paten KAI */}
        <View style={styles.headerBox} fixed>
          <View style={styles.headerLeft}>
            <View style={styles.logoContainer}>
              {logoUrl ? (
                // eslint-disable-next-line jsx-a11y/alt-text
                <PdfImage src={logoUrl} style={styles.logoImage} />
              ) : (
                <Text style={styles.bold}>KAI</Text>
              )}
            </View>
            <View style={styles.terbatasContainer}>
              <View style={styles.terbatasBox}>
                <Text style={styles.terbatasText}>TERBATAS</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerCenter}>
            <View style={styles.headerCenterTop}>
              <Text style={styles.companyName}>{DOCUMENT_HEADER.COMPANY_NAME}</Text>
              <Text style={styles.companyDivision}>SISTEM INFORMASI</Text>
            </View>
            <View style={styles.headerCenterBottom}>
              <Text style={styles.documentTitle}>
                LAPORAN PENANGANAN KELUHAN PELANGGAN
              </Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <View style={styles.metaRow}>
              <View style={styles.metaLabel}>
                <Text>No. Dokumen</Text>
              </View>
              <View style={styles.metaValue}>
                <Text>: {DOCUMENT_HEADER.DOCUMENT_NUMBER}</Text>
              </View>
            </View>
            <View style={styles.metaRow}>
              <View style={styles.metaLabel}>
                <Text>Tanggal</Text>
              </View>
              <View style={styles.metaValue}>
                <Text style={{ fontFamily: "Helvetica" }}>: {DOCUMENT_HEADER.DOCUMENT_DATE}</Text>
              </View>
            </View>
            <View style={styles.metaRow}>
              <View style={styles.metaLabel}>
                <Text>Versi</Text>
              </View>
              <View style={styles.metaValue}>
                <Text>: {DOCUMENT_HEADER.VERSION}</Text>
              </View>
            </View>
            <View style={styles.metaRowLast}>
              <View style={styles.metaLabel}>
                <Text>Halaman</Text>
              </View>
              <View style={styles.metaValue}>
                <Text
                  style={{ fontFamily: "Helvetica" }}
                  render={({ pageNumber, totalPages }) => `: ${pageNumber} dari ${totalPages}`}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Identitas PIC & Ringkasan */}
        <View style={styles.infoBar}>
          <View style={styles.infoLeft}>
            <Text style={styles.infoLine}>
              Petugas PIC: <Text style={styles.bold}>{report.pic.name}</Text> (NIPP:{" "}
              {report.pic.nipp})
            </Text>
            <Text style={styles.infoLine}>
              Filter Status:{" "}
              <Text style={styles.bold}>{report.statusFilterLabel.toUpperCase()}</Text>
            </Text>
            <Text>Waktu Cetak: {report.generatedAtLabel}</Text>
          </View>
          <View style={styles.infoRight}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Total Keluhan</Text>
              <Text style={styles.statValue}>{report.summary.total}</Text>
            </View>
            <View style={[styles.statCard, styles.statCardOnTime]}>
              <Text style={[styles.statLabel, { color: "#065f46" }]}>Tepat Waktu</Text>
              <Text style={[styles.statValue, { color: "#065f46" }]}>
                {report.summary.onTimeCount}
              </Text>
            </View>
            <View style={[styles.statCard, styles.statCardOverdue]}>
              <Text style={[styles.statLabel, { color: "#9f1239" }]}>Terlambat</Text>
              <Text style={[styles.statValue, { color: "#9f1239" }]}>
                {report.summary.overdueCount}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Tanpa SLA</Text>
              <Text style={[styles.statValue, { color: "#334155" }]}>
                {report.summary.noSlaCount}
              </Text>
            </View>
          </View>
        </View>

        {/* Tabel */}
        <View style={styles.table}>
          <View style={styles.tableHeader} fixed>
            <View style={[styles.th, { width: cols.no }]}>
              <Text style={styles.thText}>No</Text>
            </View>
            <View style={[styles.th, { width: cols.num }]}>
              <Text style={styles.thText}>No. Keluhan &amp; Tgl</Text>
            </View>
            <View style={[styles.th, { width: cols.cust }]}>
              <Text style={styles.thText}>Pelanggan &amp; Kategori</Text>
            </View>
            <View style={[styles.th, { width: cols.desc }]}>
              <Text style={styles.thText}>Uraian &amp; Tindakan Penanganan</Text>
            </View>
            <View style={[styles.th, { width: cols.status }]}>
              <Text style={styles.thText}>Status Penanganan</Text>
            </View>
            <View style={[styles.th, { width: cols.sla }]}>
              <Text style={styles.thText}>Target &amp; Tenggat SLA</Text>
            </View>
            <View style={[styles.th, styles.lastCol, { width: cols.late }]}>
              <Text style={styles.thText}>Status SLA &amp; Keterlambatan</Text>
            </View>
          </View>

          {report.rows.length === 0 ? (
            <View
              style={[
                styles.tableRow,
                { justifyContent: "center", alignItems: "center", padding: 14 },
              ]}
            >
              <Text style={{ color: "#64748b", fontStyle: "italic" }}>
                Tidak ada keluhan yang ditugaskan kepada Anda pada status &ldquo;
                {report.statusFilterLabel}&rdquo;.
              </Text>
            </View>
          ) : (
            report.rows.map((row, idx) => (
              <View
                key={row.id}
                wrap={false}
                style={[styles.tableRow, row.isOverdue ? styles.tableRowOverdue : {}]}
              >
                <View style={[styles.td, { width: cols.no, alignItems: "center" }]}>
                  <Text style={styles.bold}>{idx + 1}</Text>
                </View>

                <View style={[styles.td, { width: cols.num }]}>
                  <Text style={styles.bold}>{row.complaintNumber}</Text>
                  <Text style={styles.subText}>{row.dateLabel}</Text>
                  {row.daopOrStation ? <Text style={styles.subText}>{row.daopOrStation}</Text> : null}
                </View>

                <View style={[styles.td, { width: cols.cust }]}>
                  <Text style={styles.bold}>{row.customerName}</Text>
                  <Text style={styles.subText}>Sumber: {row.source}</Text>
                  <Text style={styles.subText}>Kategori: {row.categoryName}</Text>
                </View>

                <View style={[styles.td, { width: cols.desc }]}>
                  <Text>{row.description.replace(/\n+/g, " ")}</Text>
                  {row.correctiveAction ? (
                    <View style={styles.actionBlock}>
                      <Text>
                        <Text style={styles.bold}>PERBAIKAN: </Text>
                        {row.correctiveAction.replace(/\n+/g, " ")}
                      </Text>
                    </View>
                  ) : null}
                  {row.preventiveAction ? (
                    <Text style={{ fontSize: 6.5, marginTop: 2 }}>
                      <Text style={styles.bold}>PENCEGAHAN: </Text>
                      {row.preventiveAction.replace(/\n+/g, " ")}
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.td, { width: cols.status, alignItems: "center" }]}>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusPillText}>{row.statusLabel}</Text>
                  </View>
                  {row.rejectionCount > 0 ? (
                    <Text style={{ fontSize: 6.3, color: "#92400e", marginTop: 3 }}>
                      Revisi: {row.rejectionCount}x
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.td, { width: cols.sla }]}>
                  <Text>
                    <Text style={styles.bold}>Target: </Text>
                    {row.slaTargetLabel}
                  </Text>
                  <Text style={{ marginTop: 2 }}>
                    <Text style={styles.bold}>Tenggat: </Text>
                    {row.slaDeadlineLabel}
                  </Text>
                  {row.isExtended ? (
                    <Text style={{ fontSize: 6.3, color: "#1e3a8a", marginTop: 2 }}>
                      (Diperpanjang)
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.td, styles.lastCol, { width: cols.late, alignItems: "center" }]}>
                  {row.isOverdue ? (
                    <>
                      <View style={styles.overduePill}>
                        <Text style={styles.overduePillText}>TERLAMBAT</Text>
                      </View>
                      <Text style={styles.overdueDuration}>{row.lateDurationLabel}</Text>
                    </>
                  ) : row.slaStatus === "ON_TIME" ? (
                    <View style={styles.onTimePill}>
                      <Text style={styles.onTimePillText}>TEPAT WAKTU</Text>
                    </View>
                  ) : (
                    <Text style={{ color: "#64748b", fontStyle: "italic" }}>Belum Dihitung</Text>
                  )}
                </View>
              </View>
            ))
          )}
        </View>

        {/* Tanda Tangan */}
        <View style={styles.signatureSection} wrap={false}>
          <View style={styles.signatureBox}>
            <Text style={styles.signatureRole}>Dibuat Oleh,</Text>
            <Text style={styles.signatureSubRole}>Petugas Penanggung Jawab (PIC)</Text>
            <Text style={styles.signatureName}>{report.pic.name}</Text>
            <Text style={styles.signatureMeta}>NIPP: {report.pic.nipp}</Text>
            <Text style={styles.signatureMeta}>Tanggal: {docDate}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
