const dicts = {
  id: {
    dashboard: "Dashboard",
    editor: "Editor",
    workflows: "Workflows",
    templates: "Templates",
    executions: "Executions",
    credentials: "Credentials",
    settings: "Settings",
    bug: "Laporkan Bug",
    save: "Simpan",
    run: "Run",
    import: "Import",
    searchNode: "Cari node...",
    tourSkip: "Lewati",
    tourPrev: "Kembali",
    tourNext: "Lanjut",
    tourDone: "Selesai"
  },
  en: {
    dashboard: "Dashboard",
    editor: "Editor",
    workflows: "Workflows",
    templates: "Templates",
    executions: "Executions",
    credentials: "Credentials",
    settings: "Settings",
    bug: "Report Bug",
    save: "Save",
    run: "Run",
    import: "Import",
    searchNode: "Search node...",
    tourSkip: "Skip",
    tourPrev: "Back",
    tourNext: "Next",
    tourDone: "Done"
  },
  ja: {
    dashboard: "ダッシュボード",
    editor: "エディタ",
    workflows: "ワークフロー",
    templates: "テンプレート",
    executions: "実行履歴",
    credentials: "認証情報",
    settings: "設定",
    bug: "バグ報告",
    save: "保存",
    run: "実行",
    import: "インポート",
    searchNode: "ノードを検索...",
    tourSkip: "スキップ",
    tourPrev: "戻る",
    tourNext: "次へ",
    tourDone: "完了"
  },
  zh: {
    dashboard: "仪表盘",
    editor: "编辑器",
    workflows: "工作流",
    templates: "模板",
    executions: "执行记录",
    credentials: "凭据",
    settings: "设置",
    bug: "报告问题",
    save: "保存",
    run: "运行",
    import: "导入",
    searchNode: "搜索节点...",
    tourSkip: "跳过",
    tourPrev: "上一步",
    tourNext: "下一步",
    tourDone: "完成"
  }
};

const saved = typeof window !== "undefined" ? localStorage.getItem("noct-lang") : null;
let current = $state(saved && dicts[saved] ? saved : "id");

if (typeof document !== "undefined") document.documentElement.lang = current;

export function getLang() {
  return current;
}

export function setLang(code) {
  if (!dicts[code]) return;
  current = code;
  if (typeof window !== "undefined") {
    localStorage.setItem("noct-lang", code);
    document.documentElement.lang = code;
  }
}

export function t(key) {
  return dicts[current]?.[key] ?? dicts.id[key] ?? key;
}
