"use client";
import { useRef, useState, useEffect } from "react";
const icons: Record<string, string> = {
  Lịch: "M4 5h16v16H4z M4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2",
  "Tổng quan": "M3 3h7v8H3z M14 3h7v5h-7z M3 15h7v6H3z M14 12h7v9h-7z",
  "Lưu trú":
    "M5 3h14a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5z M3 7h3M3 12h3M3 17h3 M10 9a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M9 17c0-4 7-4 7 0",
  "Thu tiền":
    "M4 7h16v13H4a1 1 0 0 1-1-1V6q0-2 2-2l12-2v5M21 11h-6a2 2 0 0 0 0 5h6z",
  Thêm: "M5 12h.5M12 12h.5M19 12h.5",
  Host: "M3 20V9l9-6 9 6v11H3M9 20v-7h6v7",
  "Phiếu chi": "M4 20h16M12 16V4m-6 6 6-6 6 6",
  Duyệt: "M4 12l5 5L20 6",
  "Sổ quỹ": "M4 4h16v16H4zM4 10h16M11 10v10",
  "Báo cáo": "M4 19v-7M11 19V5M18 19v-9",
  "Căn hộ": "M4 21V4h10v17M14 9h6v12M2 21h20M8 8h2M8 12h2M8 16h2",
  "Chi phí": "M5 3h14v18l-4-2-3 2-3-2-4 2z M9 8h6M9 12h6",
  "Nhân sự":
    "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 20c0-8 12-8 12 0M16 6h6M19 3v6M16 14q6 0 6 6",
  "Nhật ký": "M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2",
};
function Icon({ name }: { name: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      stroke="currentColor"
      strokeWidth={name === "Thêm" ? 3.4 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name] || icons["Tổng quan"]} />
    </svg>
  );
}
export function Dock({
  tabs,
  active,
  choose,
  logout,
  name,
  count,
  pending,
}: {
  tabs: string[];
  active: string;
  choose: (t: string) => void;
  logout: () => void;
  name: string;
  count: number;
  pending: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (opened) dialog.current?.showModal();
  }, [opened]);
  const main = ["Lịch", "Tổng quan", "Lưu trú", "Thu tiền"].filter((x) =>
    tabs.includes(x),
  );
  function link(t: string) {
    const number = t === "Lưu trú" ? count : t === "Duyệt" ? pending : 0;
    return (
      <button
        key={t}
        type="button"
        aria-current={t === active ? "page" : undefined}
        onClick={() => {
          dialog.current?.close();
          choose(t);
        }}
      >
        <Icon name={t} />
        {t}
        {number > 0 && <b>{number > 99 ? "99+" : number}</b>}
      </button>
    );
  }
  return (
    <>
      <nav className="remDock" aria-label="Điều hướng nhanh">
        {main.map((t) => link(t))}
        <button
          type="button"
          aria-haspopup="dialog"
          className={!main.includes(active) ? "current" : ""}
          onClick={() => setOpened(true)}
        >
          <Icon name="Thêm" />
          Thêm
        </button>
      </nav>
      {opened && (
        <dialog
          onClose={() => setOpened(false)}
          className="remSheet"
          aria-label="Menu chức năng"
          ref={dialog}
          onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <div>
            <div className="rdHandle" />
            <div className="rdName">
              <strong>{name}</strong>
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                aria-label="Đóng menu"
              >
                ×
              </button>
            </div>
            <div className="rdMenu">{tabs.map((t) => link(t))}</div>
            <button
              type="button"
              className="rdExit"
              onClick={() => {
                dialog.current?.close();
                logout();
              }}
            >
              Đăng xuất
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
