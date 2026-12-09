import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createContext, runInContext } from 'node:vm'
import { it } from 'node:test'
import { createLocale, readPreferredLocale, renderSupplierRuntime } from '../i18n.mjs'
import { renderSidePanel } from '../main.mjs'

function loadPanel(preference, browserLanguage) {
  const html = renderSidePanel(preference)
  const nodes = new Map()
  const document = {
    documentElement: {},
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, {})
      return nodes.get(selector)
    },
    getElementById(id) { return this.querySelector('#' + id) },
  }
  // Execute the actual panel startup, without network or workspace actions.
  const script = /<script>\n([\s\S]*?)\n<\/script>/.exec(html)[1].split('const token =')[0]
  runInContext(script, createContext({ document, navigator: { language: browserLanguage } }))
  return { html, document, nodes }
}

it('preserves exact upstream Simplified Chinese headings and controls', () => {
  const { document, nodes } = loadPanel(undefined, 'en-US')
  assert.equal(document.documentElement.lang, 'zh-CN')
  assert.equal(document.title, '供应商模型控制台')
  assert.equal(nodes.get('#panelTitle').textContent, '供应商模型控制台')
  assert.equal(nodes.get('#statusMain').textContent, '读取状态中…')
  assert.equal(nodes.get('#probeAll').textContent, '全部测速')
  assert.equal(nodes.get('#resetHealth').textContent, '清除冷却')
  assert.equal(nodes.get('#sessionList').textContent, '暂无会话')
})

it('uses the saved locale before the browser, and falls back safely', async () => {
  // Use an isolated config fixture, never the real plugin data directory.
  const config = new URL('./fixtures/locale-config.json', import.meta.url)
  assert.equal(JSON.parse(await readFile(config, 'utf8')).locale, 'vi')
  const saved = readPreferredLocale(config)
  assert.equal(loadPanel(saved, 'zh-CN').document.documentElement.lang, 'vi')
  assert.equal(loadPanel(undefined, 'vi-VN').nodes.get('#probeAll').textContent, 'Đo tốc độ tất cả mô hình')
  assert.equal(loadPanel('zh-CN', 'vi-VN').nodes.get('#probeAll').textContent, '全部测速')
  assert.equal(loadPanel('fr-FR', 'vi-VN').document.documentElement.lang, 'vi')
  assert.equal(loadPanel('fr-FR', 'de-DE').document.documentElement.lang, 'zh-CN')
  assert.equal(readPreferredLocale(new URL('./missing-fixture', import.meta.url)), '')
  assert.ok(!renderSidePanel('</script><script>untrusted()</script>').includes('untrusted()'))
  assert.ok(!renderSupplierRuntime('</script><script>untrusted()</script>').includes('untrusted()'))
})

it('translates display diagnostics without changing opaque provider text or variable values', () => {
  const zh = createLocale('zh-CN')
  const vi = createLocale('vi')
  const source = '供应商流式响应空闲超时（90 秒无新数据）'
  assert.equal(zh.diagnostic(source), source)
  assert.equal(vi.diagnostic(source), 'Luồng phản hồi của nhà cung cấp đã hết thời gian chờ (90 giây không có dữ liệu mới)')
  assert.equal(vi.diagnostic('12 条结果 (bing)'), '12 kết quả (bing)')
  assert.equal(vi.diagnostic('CDP 页面列表读取失败：HTTP 500'), 'Không đọc được danh sách trang CDP: HTTP 500')
  assert.equal(vi.diagnostic('Unknown upstream error'), 'Unknown upstream error')
  assert.equal(zh.t('供应商模型：{0} · 推理强度：{1}', 'Provider X', '低'), '供应商模型：Provider X · 推理强度：低')
  assert.equal(vi.t('供应商模型：{0} · 推理强度：{1}', 'Provider X', 'Thấp'), 'Mô hình nhà cung cấp: Provider X · Mức suy luận: Thấp')
})
