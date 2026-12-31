import { describe, expect, it } from "vitest";
import { toVietnamese } from "./dictionary";
import source from "./vi.txt?raw";

describe("toVietnamese", () => {
  it("translates exact text and keeps the spaces around it", () => {
    expect(toVietnamese("Timeline")).toBe("Dòng thời gian");
    expect(toVietnamese(" Close ")).toBe(" Đóng ");
  });
  it("fills the changing parts", () => {
    expect(toVietnamese("Renders (3)")).toBe("Bản xuất (3)");
    expect(toVietnamese("2 errors, 1 warning")).toBe("2 lỗi, 1 cảnh báo");
    expect(toVietnamese("Reset Contrast")).toBe("Đặt lại Tương phản");
  });
  it("leaves unknown text alone", () => {
    expect(toVietnamese("antikythera.mp4")).toBeNull();
  });
  it("has no English line twice", () => {
    const keys = source
      .split(/\r?\n/)
      .filter((line) => !line.startsWith("#") && line.includes(" => "))
      .map((line) => line.split(" => ")[0]);
    expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
  });
});
