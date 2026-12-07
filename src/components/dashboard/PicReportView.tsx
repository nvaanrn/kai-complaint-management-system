"use client";

import React from "react";
import { DOCUMENT_HEADER } from "@/config/documentTemplate";
import { PicStatusReportData } from "@/lib/picReport";

export interface PicReportViewProps {
  report: PicStatusReportData;
}

export default function PicReportView({ report }: PicReportViewProps) {
  const docDate = report.generatedAtLabel.split(",")[0] || report.generatedAtLabel;

  return (
    <div className="kai-document-printable bg-white text-black font-sans leading-tight select-text w-full max-w-[1100px] mx-auto p-4 sm:p-6 print:p-0 print:m-0 print:max-w-none print:w-full">
      {/* 1. KOP / HEADER PATEN KAI 3-BAGIAN */}
      <div className="kai-header-block border border-black mb-3 text-[11px] print:text-[10px] bg-white">
        <div className="grid grid-cols-12 divide-x divide-black">
          <div className="col-span-2 flex flex-col items-center justify-between p-2 divide-y divide-black">
            <div className="h-14 flex items-center justify-center w-full pb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/kai-logo.png"
                alt="Logo KAI"
                className="h-9 w-auto object-contain max-w-full"
              />
            </div>
            <div className="w-full pt-2 flex items-center justify-center">
              <div className="border border-yellow-500 px-2 py-0.5 text-center w-full bg-yellow-50/50">
                <span className="text-yellow-600 font-extrabold text-[10px] tracking-widest block uppercase">
                  TERBATAS
                </span>
              </div>
            </div>
          </div>

          <div className="col-span-7 flex flex-col justify-between text-center divide-y divide-black">
            <div className="py-2 px-3">
              <h1 className="text-xs sm:text-sm font-black tracking-wide text-black uppercase">
                {DOCUMENT_HEADER.COMPANY_NAME}
              </h1>
              <h2 className="text-[11px] font-bold tracking-wider text-black uppercase mt-0.5">
                SISTEM INFORMASI
              </h2>
            </div>
            <div className="py-2.5 px-3 flex-1 flex items-center justify-center">
              <h3 className="text-xs sm:text-sm font-black tracking-wide text-black uppercase">
                LAPORAN PENANGANAN KELUHAN PELANGGAN
              </h3>
            </div>
          </div>

          <div className="col-span-3 text-[10px] divide-y divide-black">
            <div className="grid grid-cols-12 divide-x divide-black py-1">
              <span className="col-span-5 px-2 font-medium">No. Dokumen</span>
              <span className="col-span-7 px-2 font-mono font-bold break-all text-[9px]">
                : {DOCUMENT_HEADER.DOCUMENT_NUMBER}
              </span>
            </div>
            <div className="grid grid-cols-12 divide-x divide-black py-1">
              <span className="col-span-5 px-2 font-medium">Tanggal</span>
              <span className="col-span-7 px-2 font-medium truncate">: {DOCUMENT_HEADER.DOCUMENT_DATE}</span>
            </div>
            <div className="grid grid-cols-12 divide-x divide-black py-1">
              <span className="col-span-5 px-2 font-medium">Versi</span>
              <span className="col-span-7 px-2 font-mono font-bold truncate">
                : {DOCUMENT_HEADER.VERSION}
              </span>
            </div>
            <div className="grid grid-cols-12 divide-x divide-black py-1">
              <span className="col-span-5 px-2 font-medium">Halaman</span>
              <span className="col-span-7 px-2 font-medium">: 1 dari 1</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. IDENTITAS PIC, FILTER STATUS, & RINGKASAN KETERLAMBATAN */}
      <div className="border border-black mb-3 grid grid-cols-1 sm:grid-cols-12 divide-y sm:divide-y-0 sm:divide-x divide-black text-[10px] bg-slate-50/50">
        <div className="sm:col-span-5 p-2 space-y-0.5">
          <div>
            <span className="font-semibold text-slate-700">Petugas PIC: </span>
            <span className="font-bold text-black">{report.pic.name}</span>{" "}
            <span className="font-mono text-slate-700">(NIPP: {report.pic.nipp})</span>
          </div>
          <div>
            <span className="font-semibold text-slate-700">Filter Status: </span>
            <span className="font-bold text-black uppercase">{report.statusFilterLabel}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-700">Waktu Cetak: </span>
            <span className="text-black">{report.generatedAtLabel}</span>
          </div>
        </div>

        <div className="sm:col-span-7 p-2 grid grid-cols-4 gap-2 text-center items-center">
          <div className="border border-slate-300 rounded px-1.5 py-1 bg-white">
            <span className="block text-[9px] uppercase text-slate-500 font-bold">Total Keluhan</span>
            <span className="text-sm font-black text-black">{report.summary.total}</span>
          </div>
          <div className="border border-emerald-300 rounded px-1.5 py-1 bg-emerald-50/70">
            <span className="block text-[9px] uppercase text-emerald-800 font-bold">Tepat Waktu</span>
            <span className="text-sm font-black text-emerald-800">{report.summary.onTimeCount}</span>
          </div>
          <div className="border border-rose-400 rounded px-1.5 py-1 bg-rose-50">
            <span className="block text-[9px] uppercase text-rose-800 font-bold">Terlambat</span>
            <span className="text-sm font-black text-rose-700">{report.summary.overdueCount}</span>
          </div>
          <div className="border border-slate-300 rounded px-1.5 py-1 bg-white">
            <span className="block text-[9px] uppercase text-slate-500 font-bold">Tanpa SLA</span>
            <span className="text-sm font-black text-slate-700">{report.summary.noSlaCount}</span>
          </div>
        </div>
      </div>

      {/* 3. TABEL LAPORAN PER STATUS & PENANDA KETERLAMBATAN */}
      <table className="kai-doc-table kai-document-table w-full table-fixed text-left text-[10px] print:text-[9px] border-collapse border border-black mb-4">
        <thead>
          <tr className="bg-slate-100 text-black font-bold text-center border-b border-black">
            <th style={{ width: "4%" }} className="border border-black px-1.5 py-1.5">
              No
            </th>
            <th style={{ width: "12%" }} className="border border-black px-1.5 py-1.5">
              No. Keluhan &amp; Tgl
            </th>
            <th style={{ width: "15%" }} className="border border-black px-1.5 py-1.5">
              Pelanggan &amp; Kategori
            </th>
            <th style={{ width: "26%" }} className="border border-black px-1.5 py-1.5">
              Uraian &amp; Tindakan Penanganan
            </th>
            <th style={{ width: "12%" }} className="border border-black px-1.5 py-1.5">
              Status Penanganan
            </th>
            <th style={{ width: "15%" }} className="border border-black px-1.5 py-1.5">
              Target &amp; Tenggat SLA
            </th>
            <th style={{ width: "16%" }} className="border border-black px-1.5 py-1.5">
              Status SLA &amp; Keterlambatan
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-black text-black">
          {report.rows.length === 0 ? (
            <tr>
              <td colSpan={7} className="border border-black p-6 text-center text-slate-500 italic">
                Tidak ada keluhan yang ditugaskan kepada Anda pada status &ldquo;
                {report.statusFilterLabel}&rdquo;.
              </td>
            </tr>
          ) : (
            report.rows.map((row, idx) => (
              <tr
                key={row.id}
                className={`align-top break-inside-avoid ${
                  row.isOverdue ? "bg-rose-50/40" : "bg-white"
                }`}
              >
                <td className="border border-black p-1.5 text-center font-medium">{idx + 1}</td>
                <td className="border border-black p-1.5 break-words">
                  <div className="font-mono font-bold text-black">{row.complaintNumber}</div>
                  <div className="text-[9px] text-slate-700 mt-0.5">{row.dateLabel}</div>
                  {row.daopOrStation && (
                    <div className="text-[8.5px] text-slate-600 mt-0.5">{row.daopOrStation}</div>
                  )}
                </td>
                <td className="border border-black p-1.5 break-words">
                  <div className="font-bold text-black">{row.customerName}</div>
                  <div className="text-[9px] text-slate-700 mt-0.5">Sumber: {row.source}</div>
                  <div className="text-[9px] text-slate-700">Kategori: {row.categoryName}</div>
                </td>
                <td className="border border-black p-1.5 space-y-1 break-words leading-snug">
                  <div>{row.description}</div>
                  {row.correctiveAction && (
                    <div className="pt-1 border-t border-slate-200 text-[9px]">
                      <span className="font-bold uppercase">Perbaikan: </span>
                      <span>{row.correctiveAction}</span>
                    </div>
                  )}
                  {row.preventiveAction && (
                    <div className="text-[9px]">
                      <span className="font-bold uppercase">Pencegahan: </span>
                      <span>{row.preventiveAction}</span>
                    </div>
                  )}
                </td>
                <td className="border border-black p-1.5 text-center break-words">
                  <span className="inline-block px-1.5 py-0.5 rounded border border-slate-400 bg-white font-bold text-[8.5px] uppercase">
                    {row.statusLabel}
                  </span>
                  {row.rejectionCount > 0 && (
                    <div className="text-[8.5px] font-semibold text-amber-800 mt-1">
                      Revisi: {row.rejectionCount}x
                    </div>
                  )}
                </td>
                <td className="border border-black p-1.5 break-words text-[9px]">
                  <div>
                    <span className="font-semibold">Target: </span>
                    <span>{row.slaTargetLabel}</span>
                  </div>
                  <div className="mt-0.5">
                    <span className="font-semibold">Tenggat: </span>
                    <span>{row.slaDeadlineLabel}</span>
                  </div>
                  {row.isExtended && (
                    <div className="mt-0.5 text-[8.5px] font-semibold text-blue-900">
                      (Diperpanjang)
                    </div>
                  )}
                </td>
                <td className="border border-black p-1.5 text-center break-words">
                  {row.isOverdue ? (
                    <div className="space-y-1">
                      <span className="inline-block px-1.5 py-0.5 rounded border border-rose-600 bg-rose-100 text-rose-900 font-extrabold text-[8.5px] uppercase">
                        TERLAMBAT
                      </span>
                      <div className="text-[9px] font-bold text-rose-800">
                        {row.lateDurationLabel}
                      </div>
                    </div>
                  ) : row.slaStatus === "ON_TIME" ? (
                    <span className="inline-block px-1.5 py-0.5 rounded border border-emerald-600 bg-emerald-50 text-emerald-900 font-bold text-[8.5px] uppercase">
                      Tepat Waktu
                    </span>
                  ) : (
                    <span className="text-[9px] text-slate-500 italic">Belum Dihitung</span>
                  )}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {/* 4. BLOK TANDA TANGAN PIC */}
      <div className="kai-signature-block kai-keep-together mt-5 pt-2 flex justify-end text-center text-xs print:text-[10px] break-inside-avoid">
        <div className="w-64">
          <p className="text-slate-700 mb-1">Dibuat Oleh,</p>
          <p className="font-bold text-black">Petugas Penanggung Jawab (PIC)</p>
          <div className="h-14 flex items-end justify-center">
            <p className="font-bold text-black underline underline-offset-4">
              {report.pic.name}
            </p>
          </div>
          <p className="text-[10px] print:text-[8px] text-slate-700 mt-1 font-mono">
            NIPP: {report.pic.nipp}
          </p>
          <p className="text-[10px] print:text-[8px] text-slate-600">
            Tanggal: {docDate}
          </p>
        </div>
      </div>
    </div>
  );
}
