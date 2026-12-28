"use client";
import { useEffect, useState } from "react";
import "./login.css";

const symbols = {
  mail: (
    <>
      <rect x="2.6" y="4.6" width="18.8" height="14.8" rx="2.8" />
      <path d="m3.6 6.7 7.2 5.5q1.2 1 2.4 0l7.2-5.5" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="11.5" rx="2.7" />
      <path d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3M12 14.5V17" />
    </>
  ),
  hidden: (
    <>
      <path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  visible: (
    <>
      <path d="M2.5 2.5l19 19M9 5.5q1.4-.5 3-.5c6.3 0 10 7 10 7s-1 1.9-3 3.8M6 7C3.4 9 2 12 2 12s3.7 7 10 7q2.9 0 5.1-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  arrow: <path d="M3 12h17m-6-6 6 6-6 6" />,
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.4c0-3.4 5.6-3.3 5.6.1 0 2.3-3.1 2.2-3.1 4M12 16.8v-.1" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.9" />
    </>
  ),
  down: <path d="m6 9 6 6 6-6" />,
  shield: (
    <path d="M12 2 3.8 5v6c0 5 3.3 8.5 8.2 11 4.9-2.5 8.2-6 8.2-11V5ZM8.4 11.8l2.5 2.6 4.9-5" />
  ),
};
function Glyph({ name }: { name: keyof typeof symbols }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {symbols[name]}
    </svg>
  );
}
type Props = {
  busy: boolean;
  message: string;
  onLogin: (form: FormData) => void;
};
export default function Login({ busy, message, onLogin }: Props) {
  const [theme,setTheme]=useState("emerald");
  useEffect(()=>{try{const t=localStorage.getItem("rem:look:gate");if(t&&["emerald","midnight","sand"].includes(t))setTheme(t)}catch{}},[]);
  const [show, setShow] = useState(false),
    [caps, setCaps] = useState(false);
  const warning = message !== "Vui lòng đăng nhập." ? message : "";
  return (
    <main className="remGate" data-look={theme} lang="vi">
      <div className="remScene">
        <div className="remMobileBrand" role="img" aria-label="REM" />
        <div className="remPlace">
          <div className="remRule" aria-hidden="true" />
          <p>RiverGate Residence</p>
          <span>
            <Glyph name="pin" />
            Quận 4, TP. Hồ Chí Minh
          </span>
        </div>
      </div>
      <div className="remEntry">
        <div className="remContent">
          <div className="remBrand" role="img" aria-label="REM" />
          <h1>Chào mừng trở lại</h1>
          <p className="remSub">Đăng nhập vào hệ thống quản lý căn hộ REM.</p>
          <form
            method="post"
            aria-label="Đăng nhập REM"
            aria-busy={busy}
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              setShow(false);
              setCaps(false);
              onLogin(new FormData(e.currentTarget));
            }}
          >
            <label htmlFor="remEmail">Email</label>
            <div className="remControl">
              <Glyph name="mail" />
              <input
                id="remEmail"
                name="email"
                type="email"
                placeholder="Nhập địa chỉ email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </div>
            <label htmlFor="remPassword">Mật khẩu</label>
            <div className="remControl">
              <Glyph name="lock" />
              <input
                id="remPassword"
                name="pw"
                type={show ? "text" : "password"}
                required
                placeholder="Nhập mật khẩu"
                autoComplete="current-password"
                onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
                onBlur={() => setCaps(false)}
              />
              <button
                className="remEye"
                type="button"
                aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                aria-controls="remPassword"
                onClick={() => setShow(!show)}
              >
                <Glyph name={show ? "visible" : "hidden"} />
              </button>
            </div>
            {caps && (
              <p className="remCaps" role="status">
                Bạn đang bật Caps Lock.
              </p>
            )}
            {!busy && warning && (
              <p className="remError" role="alert">
                {warning}
              </p>
            )}
            <button className="remSubmit" disabled={busy} type="submit">
              {busy ? (
                <>
                  <i aria-hidden="true" />
                  Đang kết nối…
                </>
              ) : (
                <>
                  Đăng nhập <Glyph name="arrow" />
                </>
              )}
            </button>
          </form>
          <details className="remHelp">
            <summary>
              <Glyph name="help" />
              Cần hỗ trợ đăng nhập?
              <Glyph name="down" />
            </summary>
            <p>
              Kiểm tra email và phím Caps Lock. Nếu quên mật khẩu hoặc chưa có
              tài khoản, hãy liên hệ quản trị viên REM để được hỗ trợ.
            </p>
          </details>
        </div>
        <footer className="remFoot">
          <Glyph name="shield" />
          Dành cho nhân viên REM
        </footer>
      </div>
    </main>
  );
}
