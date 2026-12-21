import { createRemoteI18n } from '@xpert-ai/plugin-shadcn-ui/i18n'

export const i18n = createRemoteI18n({
  en: {
    title: 'Delivery files', count: '{{count}} files', one: '1 file', refresh: 'Refresh',
    summary: 'Delivery summary', acceptance: 'The agent report does not establish formal acceptance.',
    archive: 'Delivery ZIP', source: 'Source', test: 'Test', package: 'Package', report: 'Report', bytes: '{{size}} bytes',
    download: 'Download', downloading: 'Downloading…', failed: 'Download failed. Refresh the list and check project access and the original file.',
    requested: 'Check your downloads to confirm the file was saved. If the download was canceled, try again.',
    mismatch: 'The file does not match the delivery receipt. Nothing was saved. Check the original file before retrying.',
    loading: 'Loading files…', missing: 'Open a delivery card to view its files.',
    unavailable: 'Files unavailable. Check project access and refresh.',
    previous: 'Previous', next: 'Next', page: 'Page {{page}} of {{pages}}'
  },
  'zh-Hans': {
    title: '交付文件', count: '{{count}} 个文件', one: '1 个文件', refresh: '刷新',
    summary: '交付摘要', acceptance: '助手报告仅供参考，不能作为正式验收凭证。',
    archive: '交付 ZIP', source: '源码', test: '测试', package: '软件包', report: '报告', bytes: '{{size}} 字节',
    download: '下载', downloading: '下载中…', failed: '下载失败，请刷新清单并检查项目权限和原文件。',
    requested: '请查看下载记录，确认文件已保存。若下载被取消，可重试。',
    mismatch: '文件与交付回执不符，未保存。请核对原文件后重试。',
    loading: '正在加载文件…', missing: '请从交付卡片打开文件清单。', unavailable: '暂时无法读取文件，请检查项目权限后刷新。',
    previous: '上一页', next: '下一页', page: '第 {{page}} 页，共 {{pages}} 页'
  },
  'zh-Hant': {
    title: '交付檔案', count: '{{count}} 個檔案', one: '1 個檔案', refresh: '重新整理',
    summary: '交付摘要', acceptance: '助手報告僅供參考，不能作為正式驗收憑證。',
    archive: '交付 ZIP', source: '原始碼', test: '測試', package: '軟體套件', report: '報告', bytes: '{{size}} 位元組',
    download: '下載', downloading: '下載中…', failed: '下載失敗，請重新整理清單並檢查專案權限和原始檔案。',
    requested: '請查看下載記錄，確認檔案已儲存。若下載已取消，可重試。',
    mismatch: '檔案與交付回執不符，未儲存。請核對原始檔案後重試。',
    loading: '正在載入檔案…', missing: '請從交付卡片開啟檔案清單。', unavailable: '暫時無法讀取檔案，請檢查專案權限後重新整理。',
    previous: '上一頁', next: '下一頁', page: '第 {{page}} 頁，共 {{pages}} 頁'
  }
})
