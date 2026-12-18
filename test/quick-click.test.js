const test = require("node:test");
const assert = require("node:assert/strict");
const { parseClickTarget, findTarget } = require("../app/quick-click");

test("spoken click commands become a single on-screen target", () => {
  assert.deepEqual(parseClickTarget("点击发送"), { label: "发送", action: "click" });
  assert.deepEqual(parseClickTarget("帮我点一下设置按钮。"), { label: "设置", action: "click" });
  assert.deepEqual(parseClickTarget("双击「项目文件夹」"), { label: "项目文件夹", action: "double_click" });
  assert.deepEqual(parseClickTarget("右键点击桌面"), { label: "桌面", action: "right_click" });
  assert.deepEqual(parseClickTarget("切换到通讯录标签"), { label: "通讯录", action: "click" });
  assert.deepEqual(parseClickTarget("click the Save button"), { label: "Save", action: "click" });
  // Multi-step or non-click requests go to the model.
  assert.equal(parseClickTarget("点击发送然后关闭窗口"), null);
  assert.equal(parseClickTarget("帮我写一封邮件"), null);
  assert.equal(parseClickTarget("按回车"), null);
});

test("targets are matched on AX and OCR and ambiguity falls back to the model", () => {
  const ocr = {
    lines: [
      { t: "发送", x: 0.8, y: 0.9, w: 0.05, h: 0.03, c: 0.98 },
      { t: "文件 编辑 视图", x: 0.1, y: 0.01, w: 0.3, h: 0.02, c: 0.9 },
    ],
  };
  const hit = findTarget("发送", { ocr });
  assert.equal(hit.label, "发送");
  assert.equal(hit.x, 825);
  assert.equal(hit.y, 915);
  // A word inside a longer OCR line is aimed at by position.
  const sub = findTarget("视图", { ocr });
  assert.ok(sub.x > 300 && sub.x < 400);
  // AX and OCR seeing the same button is one target.
  const both = findTarget("发送", {
    ocr,
    items: [{ name: "发送", role: "button", x: 826, y: 914 }],
  });
  assert.equal(both.source, "ax");
  // Two identical labels far apart: ambiguous, let the model decide.
  const twice = findTarget("发送", {
    ocr: { lines: [...ocr.lines, { t: "发送", x: 0.2, y: 0.5, w: 0.05, h: 0.03, c: 0.98 }] },
  });
  assert.equal(twice, null);
  // ReaDive's own bar is never a target.
  assert.equal(findTarget("发送", { ocr, exclude: { x: 780, y: 880, w: 100, h: 60 } }), null);
});
