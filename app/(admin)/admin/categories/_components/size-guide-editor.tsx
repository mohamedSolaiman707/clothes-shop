"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SizeGuide } from "@/types";

// Creative-display phase: size-guide table editor for a category.
// Simple grid the owner can fill without technical knowledge: rename
// columns, add/remove columns and rows, type measurements as text
// (e.g. "96" or "96-100"). The server cleans on save — an empty or
// half-filled table is stored as NO guide, so nothing blank or
// invented ever reaches the storefront.

type Props = {
  value: SizeGuide | null;
  onChange: (value: SizeGuide | null) => void;
};

const TEMPLATE: SizeGuide = {
  columns: ["المقاس", "الصدر (سم)", "الطول (سم)"],
  rows: [
    ["M", "", ""],
    ["L", "", ""],
    ["XL", "", ""],
  ],
};

const SizeGuideEditor = ({ value, onChange }: Props) => {
  if (!value) {
    return (
      <div className="mt-6 border-2 border-ink bg-paper p-4">
        <p className="font-black">جدول المقاسات</p>
        <p className="mt-1 text-sm text-neutral-600">
          جدول يظهر للعميل في صفحة المنتج يساعده يختار مقاسه. لسه مفيش
          جدول للتصنيف ده — ابدأ بقالب جاهز واملأ المقاسات الحقيقية
          بنفسك.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          onClick={() =>
            onChange({
              columns: [...TEMPLATE.columns],
              rows: TEMPLATE.rows.map((row) => [...row]),
            })
          }
        >
          ابدأ جدول مقاسات
        </Button>
      </div>
    );
  }

  const setColumn = (index: number, name: string) =>
    onChange({
      ...value,
      columns: value.columns.map((c, i) => (i === index ? name : c)),
    });

  const addColumn = () =>
    onChange({
      columns: [...value.columns, "قياس جديد (سم)"],
      rows: value.rows.map((row) => [...row, ""]),
    });

  const removeColumn = (index: number) =>
    onChange({
      columns: value.columns.filter((_, i) => i !== index),
      rows: value.rows.map((row) => row.filter((_, i) => i !== index)),
    });

  const setCell = (rowIndex: number, colIndex: number, cell: string) =>
    onChange({
      ...value,
      rows: value.rows.map((row, r) =>
        r === rowIndex
          ? row.map((c, i) => (i === colIndex ? cell : c))
          : row
      ),
    });

  const addRow = () =>
    onChange({
      ...value,
      rows: [...value.rows, value.columns.map(() => "")],
    });

  const removeRow = (index: number) =>
    onChange({ ...value, rows: value.rows.filter((_, i) => i !== index) });

  return (
    <div className="mt-6 border-2 border-ink bg-paper p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-black">جدول المقاسات</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onChange(null)}
        >
          شيل الجدول خالص
        </Button>
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        اكتب المقاسات الحقيقية بالسنتيمتر. الصف اللي من غير قياسات
        بيتمسح عند الحفظ، ولو الجدول كله فاضي مش هيظهر للعميل.
      </p>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[480px] border-2 border-ink bg-white text-sm">
          <thead>
            <tr className="border-b-2 border-ink bg-paper">
              {value.columns.map((column, colIndex) => (
                <th key={colIndex} className="p-2">
                  <div className="flex items-center gap-1">
                    <Input
                      value={column}
                      maxLength={40}
                      onChange={(e) => setColumn(colIndex, e.target.value)}
                      aria-label={`اسم عمود ${colIndex + 1}`}
                      className="font-black"
                    />
                    {value.columns.length > 2 && colIndex > 0 && (
                      <button
                        type="button"
                        aria-label={`امسح عمود ${column}`}
                        className="shrink-0 font-black text-red-600"
                        onClick={() => removeColumn(colIndex)}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-10 p-2" aria-label="إجراءات الصف" />
            </tr>
          </thead>
          <tbody>
            {value.rows.map((row, rowIndex) => (
              <tr key={rowIndex} className="border-b border-neutral-200">
                {value.columns.map((_, colIndex) => (
                  <td key={colIndex} className="p-2">
                    <Input
                      value={row[colIndex] ?? ""}
                      maxLength={40}
                      onChange={(e) =>
                        setCell(rowIndex, colIndex, e.target.value)
                      }
                      placeholder={colIndex === 0 ? "مثال: L" : "سم"}
                      aria-label={`صف ${rowIndex + 1} عمود ${colIndex + 1}`}
                    />
                  </td>
                ))}
                <td className="p-2 text-center">
                  <button
                    type="button"
                    aria-label={`امسح صف ${rowIndex + 1}`}
                    className="font-black text-red-600"
                    onClick={() => removeRow(rowIndex)}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          زوّد صف مقاس
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={value.columns.length >= 8}
          onClick={addColumn}
        >
          زوّد عمود قياس
        </Button>
      </div>
    </div>
  );
};

export default SizeGuideEditor;
