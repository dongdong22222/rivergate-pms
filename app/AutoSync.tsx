"use client";
import { useEffect, useRef } from "react";
import { db } from "./Access";
import { check } from "./Sync";
import type { Data } from "./page";
const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
export default function AutoSync({
  data,
  ack,
  report,
  stop,
}: {
  data: Data;
  ack: (v: Data) => boolean;
  report: (text: string) => void;
  stop: (text: string) => void;
}) {
  const latest = useRef({ data, ack, report, stop });
  const changed = useRef(0);
  useEffect(() => {
    if (latest.current.data !== data) changed.current = Date.now();
    latest.current = { data, ack, report, stop };
  });
  useEffect(() => {
    let alive = true,
      working = false,
      nextRead = 0;
    changed.current = Date.now();
    const tick = async () => {
      if (!alive || working) return;
      const base = latest.current.data;
      const sync = base.sync;
      if (!sync || !sync.rev || sync.project !== project)
        return latest.current.stop("Kiểm tra liên kết dự án.");
      const due = sync.dirty && Date.now() - changed.current >= 8000;
      if (!due && Date.now() < nextRead) return;
      working = true;
      try {
        const c = db();
        const result = await c
          .from("rvg_snapshots")
          .select("revision")
          .order("revision", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!alive) return;
        if (result.error || !result.data)
          throw Error("Không đọc được Supabase. Kiểm tra mạng và quyền Admin.");
        const remote = result.data.revision;
        if (remote !== sync.rev)
          throw Error(
            "Bản chung " +
              remote +
              " khác bản máy " +
              sync.rev +
              ". Tải bản sao và đối chiếu trước khi nhận.",
          );
        nextRead = Date.now() + 30000;
        if (!due || base !== latest.current.data) {
          latest.current.report(
            "Đã kiểm tra bản " +
              remote +
              " lúc " +
              new Date().toLocaleTimeString("vi-VN"),
          );
          return;
        }
        check(base);
        const payload = { ...base };
        delete payload.sync;
        latest.current.report("Đang gửi bản " + (remote + 1) + "…");
        const response = await c
          .from("rvg_snapshots")
          .insert({ revision: remote + 1, payload })
          .select("revision")
          .single();
        if (!alive) return;
        if (response.error || response.data?.revision !== remote + 1)
          throw Error(
            "Chưa xác nhận gửi thành công. Kiểm tra bản chung trước khi gửi tiếp.",
          );
        const current = latest.current.data;
        if (
          current.sync?.rev !== remote ||
          !latest.current.ack({
            ...current,
            sync: { ...sync, rev: remote + 1, dirty: current !== base },
          })
        )
          throw Error(
            "Đã gửi nhưng máy chưa cập nhật. Tải lại và kiểm tra bản chung.",
          );
        latest.current.report(
          "Đã gửi bản " +
            (remote + 1) +
            " lúc " +
            new Date().toLocaleTimeString("vi-VN"),
        );
      } catch (e) {
        if (alive)
          latest.current.stop(
            e instanceof Error ? e.message : "Kiểm tra kết nối.",
          );
      } finally {
        working = false;
      }
    };
    void tick();
    const timer = setInterval(tick, 1000);
    function focus() {
      nextRead = 0;
      void tick();
    }
    function warn(e: BeforeUnloadEvent) {
      if (latest.current.data.sync?.dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("focus", focus);
    window.addEventListener("beforeunload", warn);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      window.removeEventListener("beforeunload", warn);
    };
  }, []);
  return null;
}
