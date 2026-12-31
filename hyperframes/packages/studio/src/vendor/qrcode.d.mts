/** The part of qrcode-generator 2.0.4 (MIT, Kazuhiko Arase) that the app uses. */
export function qrcode(
  /** 0 picks the smallest size that fits. */
  typeNumber: 0,
  errorCorrectionLevel: "L" | "M" | "Q" | "H",
): {
  addData(data: string): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, column: number): boolean;
};
