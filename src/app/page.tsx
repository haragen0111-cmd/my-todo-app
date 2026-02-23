"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, CheckCircle2, Circle, Calendar, AlertTriangle } from "lucide-react";

// タスクの型定義
interface Todo {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
  dueDate?: string; // YYYY-MM-DD
  notified?: boolean;
}

export default function Home() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [dueDateValue, setDueDateValue] = useState("");
  const [isMounted, setIsMounted] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | "unsupported">("default");
  const [teamsWebhookUrl, setTeamsWebhookUrl] = useState("");
  const [showTeamsSettings, setShowTeamsSettings] = useState(false);

  // 初回マウント時にlocalStorageからデータを読み込み
  useEffect(() => {
    setIsMounted(true);
    const savedTodos = localStorage.getItem("my-todo-app-tasks");
    if (savedTodos) {
      try {
        setTodos(JSON.parse(savedTodos));
      } catch (e) {
        console.error("Failed to parse todos from localStorage", e);
      }
    }

    const savedWebhook = localStorage.getItem("my-todo-app-teams-webhook");
    if (savedWebhook) {
      setTeamsWebhookUrl(savedWebhook);
    }

    // ブラウザ通知の状態を確認
    if (!("Notification" in window)) {
      setNotificationStatus("unsupported");
    } else {
      setNotificationStatus(Notification.permission);
      if (Notification.permission === "default") {
        Notification.requestPermission().then(status => setNotificationStatus(status));
      }
    }
  }, []);

  // todosの状態が変化するたびにlocalStorageに保存
  useEffect(() => {
    if (isMounted) {
      localStorage.setItem("my-todo-app-tasks", JSON.stringify(todos));
    }
  }, [todos, isMounted]);

  // Webhook URLを保存
  const saveTeamsWebhook = (url: string) => {
    setTeamsWebhookUrl(url);
    localStorage.setItem("my-todo-app-teams-webhook", url);
  };

  // Teams通知送信ロジック
  const sendTeamsNotification = async (todoText: string) => {
    if (!teamsWebhookUrl) return;

    try {
      // Teamsの標準的なMessageCard形式
      const payload = {
        "@type": "MessageCard",
        "@context": "http://schema.org/extensions",
        "themeColor": "0078D7",
        "summary": "タスク期限通知",
        "sections": [{
          "activityTitle": "🕒 タスクの期限が近づいています",
          "activitySubtitle": "ToDoアプリからの通知",
          "facts": [{
            "name": "タスク名",
            "value": todoText
          }],
          "markdown": true
        }]
      };

      await fetch(teamsWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        mode: 'no-cors' // Teams WebhookはCORS制限がある場合が多いため
      });
      console.log("Teams notification sent for:", todoText);
    } catch (e) {
      console.error("Failed to send Teams notification:", e);
    }
  };

  // 通知チェックロジック
  const checkDeadlines = useCallback(() => {
    console.log("Checking deadlines...");
    if (!("Notification" in window) || Notification.permission !== "granted") {
      return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 3日後の日付を計算
    const threeDaysLater = new Date(today);
    threeDaysLater.setDate(today.getDate() + 3);

    let updated = false;
    const newTodos = todos.map(todo => {
      if (!todo.completed && todo.dueDate && !todo.notified) {
        // 頑丈な日付パース (ローカルタイムとして扱う)
        // YYYY-MM-DD または YYYY/MM/DD 等に対応
        const dateParts = todo.dueDate.split(/[-/]/).map(Number);
        if (dateParts.length !== 3) return todo;

        const [year, month, day] = dateParts;
        const dueDate = new Date(year, month - 1, day);
        if (isNaN(dueDate.getTime())) return todo;

        dueDate.setHours(0, 0, 0, 0);

        // 期限が今日から3日以内の場合
        if (dueDate <= threeDaysLater && dueDate >= today) {
          console.log(`Triggering notification for: ${todo.text}`);

          // ブラウザ通知
          try {
            if ("Notification" in window && Notification.permission === "granted") {
              const n = new Notification("タスクの期限が近づいています", {
                body: `「${todo.text}」の期限が近づいています！`,
                icon: "/favicon.ico"
              });
              n.onclick = () => {
                window.focus();
                n.close();
              };
            }
          } catch (e) {
            console.error("Failed to show browser notification", e);
          }

          // Teams通知
          if (teamsWebhookUrl) {
            sendTeamsNotification(todo.text);
          }

          updated = true;
          return { ...todo, notified: true };
        }
      }
      return todo;
    });

    if (updated) {
      setTodos(newTodos);
    }
  }, [todos]);

  // 定期的に期限をチェック（1分ごと）
  useEffect(() => {
    if (isMounted) {
      const interval = setInterval(checkDeadlines, 60000); // 1分に1回
      checkDeadlines(); // 初回実行
      return () => clearInterval(interval);
    }
  }, [isMounted, checkDeadlines]);

  // タスクの追加
  const addTodo = () => {
    if (!inputValue.trim()) return;
    const newTodo: Todo = {
      id: crypto.randomUUID(),
      text: inputValue,
      completed: false,
      createdAt: Date.now(),
      dueDate: dueDateValue || undefined,
      notified: false,
    };
    setTodos([newTodo, ...todos]);
    setInputValue("");
    setDueDateValue("");
  };

  // エンターキーでの入力
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      addTodo();
    }
  };

  // タスクの完了状態切り替え
  const toggleTodo = (id: string) => {
    setTodos(
      todos.map((todo) =>
        todo.id === id ? { ...todo, completed: !todo.completed } : todo
      )
    );
  };

  // タスクの削除
  const deleteTodo = (id: string) => {
    setTodos(todos.filter((todo) => todo.id !== id));
  };

  // 期限が近いかどうかの判定（3日以内）
  const isCloseToDeadline = (dueDate?: string) => {
    if (!dueDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const dateParts = dueDate.split(/[-/]/).map(Number);
    if (dateParts.length !== 3) return false;

    const [year, month, day] = dateParts;
    const deadline = new Date(year, month - 1, day);
    if (isNaN(deadline.getTime())) return false;

    deadline.setHours(0, 0, 0, 0);

    const diffTime = deadline.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return diffDays >= 0 && diffDays <= 3;
  };

  // テスト通知用
  const sendTestNotification = () => {
    if (typeof window === "undefined") return;

    const permission = Notification.permission;
    console.log("sendTestNotification called. Permission:", permission);

    if (permission === "granted") {
      try {
        const n = new Notification("テスト通知", {
          body: "通知機能の呼び出しに成功しました。これが見えない場合は、Windowsの通知設定や「集中モード」を確認してください。",
          tag: "test-notification"
        });

        n.onclick = () => {
          alert("通知がクリックされました！");
          window.focus();
          n.close();
        };

        n.onshow = () => console.log("Notification shown successfully");
        n.onerror = (e) => {
          console.error("Notification object reported an error:", e);
          alert("ブラウザが通知の表示を拒否しました。ブラウザの設定を確認してください。");
        };

        alert("通知コマンドを送信しました。画面右下に表示されない場合は、OS側の設定（集中モードなど）を確認してください。");
      } catch (e) {
        console.error("Critical error creating notification:", e);
        alert("通知の作成中にエラーが発生しました: " + e);
      }
    } else if (permission === "default") {
      Notification.requestPermission().then(status => {
        setNotificationStatus(status);
        if (status === "granted") {
          new Notification("許可されました", { body: "通知が有効になりました。" });
        }
      });
    } else {
      alert("通知がブロックされています。ブラウザの設定から許可してください。");
    }
  };

  // Teamsテスト通知
  const testTeamsNotification = () => {
    if (!teamsWebhookUrl) {
      alert("Teams Webhook URLが設定されていません。");
      return;
    }
    sendTeamsNotification("これはTeams連携のテストメッセージです。");
    alert("Teamsへの送信リクエストを行いました。Teamsを確認してください。");
  };

  if (!isMounted) return null;

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans p-4 md:p-8">
      <div className="max-w-3xl mx-auto">
        <header className="mb-10 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 mb-2">
            今日のこと。
          </h1>
          <p className="text-slate-500 mb-6">期限管理と通知機能を備えたToDoリスト</p>

          <div className="flex justify-center gap-3">
            <button
              onClick={sendTestNotification}
              className={`flex items-center gap-2 text-xs px-4 py-2 rounded-full transition-all border ${notificationStatus === "granted"
                ? "bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100"
                : notificationStatus === "denied"
                  ? "bg-rose-50 text-rose-600 border-rose-100 hover:bg-rose-100"
                  : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
                }`}
            >
              <span className={`w-2 h-2 rounded-full ${notificationStatus === "granted" ? "bg-emerald-500" :
                notificationStatus === "denied" ? "bg-rose-500" : "bg-slate-400"
                }`} />
              {notificationStatus === "granted" ? "通知は有効です" :
                notificationStatus === "denied" ? "通知はブロックされています" : "通知を設定する"}
            </button>

            <button
              onClick={() => setShowTeamsSettings(!showTeamsSettings)}
              className={`flex items-center gap-2 text-xs px-4 py-2 rounded-full transition-all border ${teamsWebhookUrl
                  ? "bg-indigo-50 text-indigo-600 border-indigo-100 hover:bg-indigo-100"
                  : "bg-slate-50 text-slate-600 border-slate-100 hover:bg-slate-100"
                }`}
            >
              <span className={`w-2 h-2 rounded-full ${teamsWebhookUrl ? "bg-indigo-500" : "bg-slate-400"}`} />
              Teams連携: {teamsWebhookUrl ? "設定済み" : "未設定"}
            </button>
          </div>

          {showTeamsSettings && (
            <div className="mt-4 p-4 bg-indigo-50 rounded-2xl border border-indigo-100 text-left animate-in fade-in slide-in-from-top-2 duration-300">
              <h3 className="text-sm font-bold text-indigo-900 mb-2">Microsoft Teams 連携設定</h3>
              <p className="text-xs text-indigo-700 mb-3 font-medium">
                ※コミュニティ版をご利用の場合は、設定ガイド（下にリンクがあります）の「個人用Teamsでの設定手順」を必ず確認してください。
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="https://outlook.office.com/webhook/..."
                  value={teamsWebhookUrl}
                  onChange={(e) => saveTeamsWebhook(e.target.value)}
                  className="flex-1 bg-white border border-indigo-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  onClick={testTeamsNotification}
                  className="bg-indigo-600 text-white text-xs px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
                >
                  テスト送信
                </button>
              </div>
            </div>
          )}
        </header>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 shadow-sm mb-8">
          <div className="flex flex-col md:flex-row gap-3">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="新しいタスクを入力..."
              className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all"
            />
            <div className="flex gap-2">
              <div className="relative flex-1 md:w-48">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input
                  type="date"
                  value={dueDateValue}
                  onChange={(e) => setDueDateValue(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent transition-all appearance-none"
                />
              </div>
              <button
                onClick={addTodo}
                className="bg-slate-900 text-white rounded-xl px-6 py-3 font-medium hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center gap-2 shrink-0"
              >
                <Plus size={20} />
                <span>追加</span>
              </button>
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-3 ml-1">
            ※ 期限を設定すると、3日前にお知らせします。
          </p>
        </div>

        <div className="space-y-3">
          {todos.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
              <p className="text-slate-400">タスクはまだありません。新しいことを始めましょう。</p>
            </div>
          ) : (
            todos.map((todo) => {
              const nearDeadline = isCloseToDeadline(todo.dueDate) && !todo.completed;
              return (
                <div
                  key={todo.id}
                  className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${todo.completed
                    ? "bg-slate-50 border-slate-100 opacity-60"
                    : nearDeadline
                      ? "bg-amber-50 border-amber-200 hover:border-amber-300 shadow-sm"
                      : "bg-white border-slate-200 hover:border-slate-300 shadow-sm"
                    }`}
                >
                  <button
                    onClick={() => toggleTodo(todo.id)}
                    className={`shrink-0 transition-colors ${todo.completed ? "text-slate-400" : "text-slate-300 hover:text-slate-900"
                      }`}
                  >
                    {todo.completed ? (
                      <CheckCircle2 size={24} className="fill-slate-100" />
                    ) : (
                      <Circle size={24} />
                    )}
                  </button>
                  <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
                    <span
                      className={`text-lg font-medium ${todo.completed ? "line-through text-slate-400" : "text-slate-700"
                        }`}
                    >
                      {todo.text}
                    </span>
                    {todo.dueDate && (
                      <div className={`flex items-center gap-1.5 text-sm ${todo.completed ? "text-slate-300" : nearDeadline ? "text-amber-600 font-bold" : "text-slate-400"
                        }`}>
                        <Calendar size={14} />
                        <span>期限: {todo.dueDate}</span>
                        {nearDeadline && (
                          <AlertTriangle size={14} className="animate-pulse" />
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => deleteTodo(todo.id)}
                    className="text-slate-300 hover:text-red-500 transition-colors p-2"
                    aria-label="削除"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {todos.length > 0 && (
          <footer className="mt-8 pt-6 border-t border-slate-100 text-center">
            <p className="text-sm text-slate-400">
              全 {todos.length} 件のタスク / 完了 {todos.filter(t => t.completed).length} 件
            </p>
          </footer>
        )}
      </div>
    </div>
  );
}
