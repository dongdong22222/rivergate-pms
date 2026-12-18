export type Lease = Partial<
  Record<
    | "block"
    | "floor"
    | "owner"
    | "phone"
    | "start"
    | "end"
    | "due"
    | "deposit"
    | "returned"
    | "management"
    | "internet",
    string
  >
>;
export function balance(l: Lease = {}) {
  return Number(l.deposit || 0) - Number(l.returned || 0);
}
export function LeaseFields({
  value: l = {},
  change,
}: {
  value?: Lease;
  change: (l: Lease) => void;
}) {
  const fields = [
    ["block", "Block", "text"],
    ["floor", "Tầng", "text"],
    ["owner", "Tên chủ nhà", "text"],
    ["phone", "Điện thoại", "tel"],
    ["start", "Bắt đầu", "date"],
    ["end", "Kết thúc", "date"],
    ["due", "Ngày trả tiền thuê (1–31)", "number"],
    ["management", "Phí quản lý / tháng", "number"],
    ["internet", "Internet / tháng", "number"],
    ["deposit", "Cọc đã giao", "number"],
    ["returned", "Cọc đã nhận lại", "number"],
  ] as const;
  return (
    <fieldset className="rounded-xl bg-teal-50 p-4">
      <legend className="font-semibold text-teal-900">
        Hợp đồng và tiền cọc · VNĐ
      </legend>
      <div className="grid grid-cols-2 gap-3">
        {fields.map(([k, title, type]) => (
          <label key={k} className="text-sm">
            {title}
            <input
              name={k}
              type={type}
              min={k === "due" ? 1 : type === "number" ? 0 : undefined}
              max={
                k === "due" ? 31 : type === "number" ? 999999999999 : undefined
              }
              className="mt-1 w-full rounded-lg border border-teal-100 bg-white p-2"
              value={l[k] ?? ""}
              onChange={(e) => change({ ...l, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <p className="mt-3 font-semibold text-teal-800">
        Chủ nhà còn giữ {balance(l).toLocaleString("vi-VN")} đ
      </p>
    </fieldset>
  );
}
