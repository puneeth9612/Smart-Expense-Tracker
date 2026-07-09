import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell
} from 'recharts';
import {
  ShoppingCart, Car, UtensilsCrossed, Zap, ShoppingBag, HeartPulse, Clapperboard,
  CircleEllipsis, Plus, Trash2, X, Settings2, Wallet, ChevronLeft, ChevronRight, Sprout
} from 'lucide-react';

// ---------- constants ----------

const CATEGORIES = [
  { key: 'groceries',     label: 'Groceries',     Icon: ShoppingCart,      color: '#8FA894' },
  { key: 'transport',     label: 'Transport',     Icon: Car,               color: '#6E8CA0' },
  { key: 'dining',        label: 'Dining',        Icon: UtensilsCrossed,   color: '#C17F6B' },
  { key: 'utilities',     label: 'Utilities',     Icon: Zap,               color: '#C4A661' },
  { key: 'shopping',      label: 'Shopping',      Icon: ShoppingBag,       color: '#9C8FA8' },
  { key: 'health',        label: 'Health',        Icon: HeartPulse,        color: '#6FA79A' },
  { key: 'entertainment', label: 'Entertainment', Icon: Clapperboard,      color: '#B98590' },
  { key: 'other',         label: 'Other',         Icon: CircleEllipsis,    color: '#A69C8D' },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));
const STORAGE_KEY = 'expense-tracker-data-v1';
const CURRENCY = '\u20B9';

const todayISO = () => new Date().toISOString().slice(0, 10);

function fmt(n) {
  const v = Math.round(n);
  return CURRENCY + v.toLocaleString('en-IN');
}

function daysInMonth(year, monthIdx) {
  return new Date(year, monthIdx + 1, 0).getDate();
}

// ---------- animation helpers ----------

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function useCountUp(value, duration = 700) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) { setDisplay(value); fromRef.current = value; return; }
    const from = fromRef.current;
    const to = value;
    if (from === to) return;
    const start = performance.now();
    cancelAnimationFrame(rafRef.current);

    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = to;
      }
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration]);

  return display;
}

// ---------- small UI atoms ----------

function IconBtn({ onClick, children, label, active }) {
  return (
    <button
      className={'icon-btn' + (active ? ' icon-btn--active' : '')}
      onClick={onClick}
      aria-label={label}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

function Stone({ cat, spent, budget, delay }) {
  const hasBudget = budget > 0;
  const ratio = hasBudget ? spent / budget : 0;
  const pct = hasBudget ? Math.min(100, ratio * 100) : (spent > 0 ? 100 : 0);
  const over = hasBudget && spent > budget;
  const fillColor = over ? '#C17F6B' : cat.color;
  const { Icon } = cat;
  const displaySpent = useCountUp(spent, 800);

  return (
    <div className="stone-col" style={{ transitionDelay: delay + 'ms' }}>
      <div className={'stone' + (over ? ' stone--over' : '')}>
        <div
          className="stone-fill"
          style={{
            height: (hasBudget ? pct : (spent > 0 ? 62 : 6)) + '%',
            background: `linear-gradient(180deg, ${fillColor}CC 0%, ${fillColor} 100%)`
          }}
        >
          <div className="stone-wave" style={{ background: fillColor }} />
        </div>
        <Icon size={16} className="stone-icon" />
      </div>
      <div className="stone-label">{cat.label}</div>
      <div className="stone-amount">{fmt(displaySpent)}</div>
      <div className="stone-budget">
        {hasBudget ? `of ${fmt(budget)}` : 'no budget set'}
      </div>
    </div>
  );
}

// ---------- main app ----------

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [expenses, setExpenses] = useState([]);
  const [budgets, setBudgets] = useState({});
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [showAdd, setShowAdd] = useState(false);
  const [showBudgets, setShowBudgets] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimers = useRef([]);
  const [form, setForm] = useState({
    amount: '', category: CATEGORIES[0].key, note: '', date: todayISO()
  });
  const firstLoad = useRef(true);

  // load
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        setExpenses(parsed.expenses || []);
        setBudgets(parsed.budgets || {});
      }
    } catch (e) {
      // no existing data yet, that's fine
    } finally {
      setLoaded(true);
      setTimeout(() => setMounted(true), 50);
    }
  }, []);

  // save
  useEffect(() => {
    if (!loaded) return;
    if (firstLoad.current) { firstLoad.current = false; return; }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ expenses, budgets }));
    } catch (e) {
      console.error('Could not save expense data', e);
    }
  }, [expenses, budgets, loaded]);

  const monthLabel = new Date(cursor.y, cursor.m, 1)
    .toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const monthExpenses = useMemo(() => {
    return expenses.filter(e => {
      const d = new Date(e.date + 'T00:00:00');
      return d.getFullYear() === cursor.y && d.getMonth() === cursor.m;
    });
  }, [expenses, cursor]);

  const byCategory = useMemo(() => {
    const map = {};
    CATEGORIES.forEach(c => { map[c.key] = 0; });
    monthExpenses.forEach(e => { map[e.category] = (map[e.category] || 0) + Number(e.amount); });
    return map;
  }, [monthExpenses]);

  const totalSpent = useMemo(
    () => monthExpenses.reduce((s, e) => s + Number(e.amount), 0),
    [monthExpenses]
  );

  const totalBudget = useMemo(
    () => Object.values(budgets).reduce((s, v) => s + (Number(v) || 0), 0),
    [budgets]
  );

  const dailyTrend = useMemo(() => {
    const dim = daysInMonth(cursor.y, cursor.m);
    const arr = Array.from({ length: dim }, (_, i) => ({ day: i + 1, amount: 0 }));
    monthExpenses.forEach(e => {
      const d = new Date(e.date + 'T00:00:00').getDate();
      arr[d - 1].amount += Number(e.amount);
    });
    let running = 0;
    return arr.map(pt => {
      running += pt.amount;
      return { ...pt, cumulative: running };
    });
  }, [monthExpenses, cursor]);

  const barData = useMemo(
    () => CATEGORIES
      .map(c => ({ name: c.label, key: c.key, spent: byCategory[c.key] || 0, color: c.color }))
      .filter(d => d.spent > 0)
      .sort((a, b) => b.spent - a.spent),
    [byCategory]
  );

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === cursor.y && now.getMonth() === cursor.m;
  const daysElapsed = isCurrentMonth ? now.getDate() : daysInMonth(cursor.y, cursor.m);
  const dim = daysInMonth(cursor.y, cursor.m);
  const daysLeft = isCurrentMonth ? dim - daysElapsed : 0;

  const insights = useMemo(() => {
    const list = [];
    if (monthExpenses.length === 0) {
      list.push({ tone: 'calm', text: 'No expenses logged yet this month. Add your first one to see insights.' });
      return list;
    }

    const topCat = barData[0];
    if (topCat) {
      const share = totalSpent > 0 ? Math.round((topCat.spent / totalSpent) * 100) : 0;
      list.push({
        tone: 'calm',
        text: `${topCat.name} is your biggest category this month, at ${fmt(topCat.spent)} (${share}% of total).`
      });
    }

    if (totalBudget > 0 && isCurrentMonth && daysElapsed > 0) {
      const avgDaily = totalSpent / daysElapsed;
      const projected = avgDaily * dim;
      const diff = projected - totalBudget;
      if (diff > 0) {
        list.push({
          tone: 'warn',
          text: `At your current pace, you're projected to go ${fmt(diff)} over your total budget by the end of the month.`
        });
      } else {
        list.push({
          tone: 'good',
          text: `You're on pace to stay ${fmt(Math.abs(diff))} under your total budget this month.`
        });
      }
    }

    CATEGORIES.forEach(c => {
      const spent = byCategory[c.key] || 0;
      const b = Number(budgets[c.key]) || 0;
      if (b > 0 && spent > b) {
        list.push({
          tone: 'warn',
          text: `You've gone ${fmt(spent - b)} over your ${c.label.toLowerCase()} budget.`
        });
      }
    });

    if (isCurrentMonth) {
      list.push({ tone: 'calm', text: `There ${daysLeft === 1 ? 'is' : 'are'} ${daysLeft} day${daysLeft === 1 ? '' : 's'} left in ${monthLabel.split(' ')[0]}.` });
    }

    return list.slice(0, 4);
  }, [monthExpenses, barData, totalSpent, totalBudget, byCategory, budgets, isCurrentMonth, daysElapsed, dim, daysLeft, monthLabel]);

  const recent = useMemo(
    () => [...monthExpenses].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12),
    [monthExpenses]
  );

  const handleAddExpense = useCallback((e) => {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (!amt || amt <= 0) return;
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      amount: amt,
      category: form.category,
      note: form.note.trim(),
      date: form.date,
    };
    setExpenses(prev => [...prev, entry]);
    setForm({ amount: '', category: form.category, note: '', date: todayISO() });
    setShowAdd(false);

    toastTimers.current.forEach(clearTimeout);
    const catLabel = CAT_MAP[entry.category]?.label || 'expense';
    setToast({ text: `Added ${fmt(entry.amount)} to ${catLabel}`, leaving: false });
    toastTimers.current = [
      setTimeout(() => setToast(t => t ? { ...t, leaving: true } : t), 2000),
      setTimeout(() => setToast(null), 2320),
    ];
  }, [form]);

  const handleDelete = useCallback((id) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
  }, []);

  const handleBudgetChange = useCallback((key, value) => {
    setBudgets(prev => ({ ...prev, [key]: value }));
  }, []);

  const shiftMonth = (dir) => {
    setCursor(prev => {
      let m = prev.m + dir, y = prev.y;
      if (m < 0) { m = 11; y -= 1; }
      if (m > 11) { m = 0; y += 1; }
      return { y, m };
    });
  };

  const remaining = totalBudget - totalSpent;
  const spentDisplay = useCountUp(totalSpent, 800);
  const budgetDisplay = useCountUp(totalBudget, 800);
  const remainingDisplay = useCountUp(remaining, 800);

  return (
    <div className="app-root">
      <div className="bg-blobs" aria-hidden="true">
        <span className="blob blob--sage" />
        <span className="blob blob--fjord" />
        <span className="blob blob--oat" />
      </div>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');

        :root {
          --bg: #EEF0EA;
          --surface: #FBFAF6;
          --surface-2: #F4F2EC;
          --ink: #3A3B35;
          --ink-soft: #6B6C63;
          --sage: #8FA894;
          --fjord: #6E8CA0;
          --oat: #D9CFBB;
          --clay: #C17F6B;
          --mist: #DEE2D9;
          --shadow: 0 1px 2px rgba(58,59,53,0.04), 0 4px 16px rgba(58,59,53,0.06);
        }

        .app-root * { box-sizing: border-box; }
        .app-root {
          font-family: 'Inter', sans-serif;
          background: var(--bg);
          color: var(--ink);
          min-height: 100%;
          padding: 28px 20px 60px;
          -webkit-font-smoothing: antialiased;
        }
        .app-root .mono { font-family: 'IBM Plex Mono', monospace; }

        .shell { max-width: 980px; margin: 0 auto; }

        /* header */
        .header {
          display: flex; align-items: flex-start; justify-content: space-between;
          gap: 16px; margin-bottom: 28px; flex-wrap: wrap;
        }
        .brand { display: flex; align-items: center; gap: 10px; }
        .brand-mark {
          width: 34px; height: 34px; border-radius: 10px;
          background: linear-gradient(160deg, var(--sage), var(--fjord));
          display: flex; align-items: center; justify-content: center;
          color: #fff; flex-shrink: 0;
        }
        .brand-text h1 {
          font-family: 'Fraunces', serif; font-weight: 500; font-size: 26px;
          margin: 0; letter-spacing: -0.01em;
        }
        .brand-text p { margin: 2px 0 0; font-size: 13px; color: var(--ink-soft); }

        .month-nav {
          display: flex; align-items: center; gap: 6px;
          background: var(--surface); border-radius: 999px; padding: 5px 6px;
          box-shadow: var(--shadow);
        }
        .month-nav span {
          font-size: 13px; font-weight: 500; min-width: 128px; text-align: center;
        }
        .icon-btn {
          border: none; background: transparent; color: var(--ink-soft);
          width: 30px; height: 30px; border-radius: 999px; display: flex;
          align-items: center; justify-content: center; cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .icon-btn:hover { background: var(--surface-2); color: var(--ink); }
        .icon-btn--active { background: var(--sage); color: #fff; }
        .icon-btn--active:hover { background: var(--sage); color: #fff; }
        .icon-btn--primary {
          background: var(--ink); color: #fff; width: 40px; height: 40px;
        }
        .icon-btn--primary:hover { background: #2b2c27; color: #fff; }

        .header-actions { display: flex; align-items: center; gap: 10px; }

        /* stat row */
        .stat-row {
          display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-bottom: 32px;
        }
        .stat-card {
          background: var(--surface); border-radius: 16px; padding: 18px 20px;
          box-shadow: var(--shadow);
        }
        .stat-card .label {
          font-size: 12px; color: var(--ink-soft); text-transform: uppercase;
          letter-spacing: 0.06em; margin-bottom: 6px;
        }
        .stat-card .value { font-family: 'Fraunces', serif; font-size: 28px; font-weight: 500; }
        .stat-card .value.warn { color: var(--clay); }
        .stat-card .value.good { color: var(--sage); }

        /* section */
        .section-title {
          font-family: 'Fraunces', serif; font-size: 17px; font-weight: 500;
          margin: 0 0 14px; display: flex; align-items: center; gap: 8px;
        }
        .section { margin-bottom: 34px; }

        /* stones */
        .stone-row {
          display: flex; gap: 18px; overflow-x: auto; padding: 6px 2px 14px;
        }
        .stone-col {
          display: flex; flex-direction: column; align-items: center; flex-shrink: 0;
          width: 92px;
          opacity: 0; transform: translateY(10px);
          transition: opacity 0.5s ease, transform 0.5s ease;
        }
        .mounted .stone-col { opacity: 1; transform: translateY(0); }
        .stone {
          position: relative; width: 78px; height: 96px;
          border-radius: 46% 54% 51% 49% / 58% 56% 44% 42%;
          background: var(--surface-2);
          overflow: hidden;
          box-shadow: inset 0 2px 6px rgba(58,59,53,0.08), var(--shadow);
          display: flex; align-items: flex-start; justify-content: center;
        }
        .stone--over { box-shadow: inset 0 2px 6px rgba(58,59,53,0.08), 0 0 0 2px var(--clay); }
        .stone-fill {
          position: absolute; bottom: 0; left: 0; right: 0;
          transition: height 0.7s cubic-bezier(0.22, 1, 0.36, 1);
          border-radius: 0;
        }
        .stone-wave {
          position: absolute; top: -6px; left: -10%; width: 120%; height: 14px;
          border-radius: 50%; opacity: 0.9;
        }
        .stone-icon {
          position: relative; margin-top: 10px; color: var(--ink); opacity: 0.55; z-index: 2;
        }
        .stone-label { font-size: 12px; font-weight: 500; margin-top: 10px; text-align: center; }
        .stone-amount { font-family: 'IBM Plex Mono', monospace; font-size: 13px; margin-top: 2px; }
        .stone-budget { font-size: 10.5px; color: var(--ink-soft); margin-top: 1px; text-align: center; }

        /* charts grid */
        .charts-grid {
          display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px;
        }
        .card {
          background: var(--surface); border-radius: 16px; padding: 20px;
          box-shadow: var(--shadow);
        }
        .card h3 {
          font-family: 'Fraunces', serif; font-weight: 500; font-size: 15px; margin: 0 0 14px;
        }

        /* insights */
        .insights-list { display: flex; flex-direction: column; gap: 10px; }
        .insight-item {
          display: flex; gap: 10px; align-items: flex-start;
          background: var(--surface); border-radius: 12px; padding: 13px 15px;
          box-shadow: var(--shadow); font-size: 13.5px; line-height: 1.5;
        }
        .insight-dot {
          width: 7px; height: 7px; border-radius: 50%; margin-top: 6px; flex-shrink: 0;
        }
        .insight-item.calm .insight-dot { background: var(--fjord); }
        .insight-item.warn .insight-dot { background: var(--clay); }
        .insight-item.good .insight-dot { background: var(--sage); }

        /* expense list */
        .expense-list { display: flex; flex-direction: column; gap: 2px; }
        .expense-row {
          display: flex; align-items: center; gap: 12px; padding: 11px 4px;
          border-bottom: 1px solid var(--mist);
        }
        .expense-row:last-child { border-bottom: none; }
        .expense-dot {
          width: 30px; height: 30px; border-radius: 9px; flex-shrink: 0;
          display: flex; align-items: center; justify-content: center; color: #fff;
        }
        .expense-info { flex: 1; min-width: 0; }
        .expense-note { font-size: 13.5px; font-weight: 500; }
        .expense-meta { font-size: 11.5px; color: var(--ink-soft); margin-top: 1px; }
        .expense-amount { font-family: 'IBM Plex Mono', monospace; font-size: 14px; margin-right: 4px; }
        .expense-del {
          border: none; background: transparent; color: var(--ink-soft); cursor: pointer;
          padding: 6px; border-radius: 8px; opacity: 0.5; transition: opacity 0.15s ease, background 0.15s ease;
        }
        .expense-row:hover .expense-del { opacity: 1; }
        .expense-del:hover { background: var(--surface-2); color: var(--clay); }

        .empty-note { color: var(--ink-soft); font-size: 13.5px; padding: 10px 4px; }

        /* overlay forms */
        .overlay {
          position: fixed; inset: 0; background: rgba(58,59,53,0.28);
          display: flex; align-items: center; justify-content: center; z-index: 30;
          padding: 20px;
          animation: fadeIn 0.2s ease;
        }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .panel {
          background: var(--surface); border-radius: 20px; padding: 26px;
          width: 100%; max-width: 420px; box-shadow: 0 20px 60px rgba(58,59,53,0.25);
          max-height: 86vh; overflow-y: auto;
        }
        .panel-head {
          display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px;
        }
        .panel-head h3 { font-family: 'Fraunces', serif; font-weight: 500; font-size: 19px; margin: 0; }

        .field { margin-bottom: 14px; }
        .field label {
          display: block; font-size: 12px; color: var(--ink-soft); margin-bottom: 6px;
          text-transform: uppercase; letter-spacing: 0.05em;
        }
        .field input[type="text"], .field input[type="number"], .field input[type="date"] {
          width: 100%; border: 1px solid var(--mist); background: var(--surface-2);
          border-radius: 10px; padding: 10px 12px; font-size: 14px; color: var(--ink);
          font-family: inherit;
        }
        .field input:focus { outline: 2px solid var(--sage); outline-offset: 1px; }

        .cat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        .cat-chip {
          display: flex; flex-direction: column; align-items: center; gap: 5px;
          padding: 10px 4px; border-radius: 12px; border: 1.5px solid transparent;
          background: var(--surface-2); cursor: pointer; font-size: 10.5px; color: var(--ink-soft);
          transition: border-color 0.15s ease, color 0.15s ease;
        }
        .cat-chip--active { border-color: var(--sage); color: var(--ink); font-weight: 600; }

        .submit-btn {
          width: 100%; padding: 12px; border-radius: 10px; border: none;
          background: var(--ink); color: #fff; font-weight: 500; font-size: 14px;
          cursor: pointer; margin-top: 6px; transition: background 0.15s ease;
        }
        .submit-btn:hover { background: #2b2c27; }

        .budget-row {
          display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
        }
        .budget-row .cat-label { flex: 1; display: flex; align-items: center; gap: 8px; font-size: 13.5px; }
        .budget-row input {
          width: 110px; border: 1px solid var(--mist); background: var(--surface-2);
          border-radius: 8px; padding: 7px 10px; font-size: 13px; text-align: right;
          font-family: 'IBM Plex Mono', monospace;
        }
        .budget-row input:focus { outline: 2px solid var(--sage); outline-offset: 1px; }

        .close-x {
          border: none; background: transparent; color: var(--ink-soft); cursor: pointer;
          padding: 4px; border-radius: 8px;
        }
        .close-x:hover { background: var(--surface-2); }

        @media (max-width: 760px) {
          .stat-row { grid-template-columns: 1fr; }
          .charts-grid { grid-template-columns: 1fr; }
        }

        /* ambient background */
        .bg-blobs {
          position: fixed; inset: 0; overflow: hidden; z-index: 0; pointer-events: none;
        }
        .blob {
          position: absolute; border-radius: 50%; filter: blur(70px); opacity: 0.35;
        }
        .blob--sage {
          width: 420px; height: 420px; background: var(--sage);
          top: -140px; left: -120px; animation: driftA 22s ease-in-out infinite alternate;
        }
        .blob--fjord {
          width: 380px; height: 380px; background: var(--fjord);
          bottom: -160px; right: -100px; animation: driftB 26s ease-in-out infinite alternate;
        }
        .blob--oat {
          width: 300px; height: 300px; background: var(--oat);
          top: 40%; right: 18%; animation: driftC 30s ease-in-out infinite alternate;
        }
        @keyframes driftA { from { transform: translate(0, 0) scale(1); } to { transform: translate(40px, 60px) scale(1.08); } }
        @keyframes driftB { from { transform: translate(0, 0) scale(1); } to { transform: translate(-50px, -30px) scale(1.1); } }
        @keyframes driftC { from { transform: translate(0, 0) scale(1); } to { transform: translate(-30px, 40px) scale(0.95); } }

        .shell { position: relative; z-index: 1; }

        /* brand float */
        .brand-mark { animation: floatMark 4.5s ease-in-out infinite; }
        @keyframes floatMark { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }

        /* header entrance */
        .header { opacity: 0; transform: translateY(-8px); transition: opacity 0.55s ease, transform 0.55s ease; }
        .mounted .header { opacity: 1; transform: translateY(0); }

        /* icon button micro-interactions */
        .icon-btn--primary svg { transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .icon-btn--primary:hover svg { transform: rotate(90deg); }
        .icon-btn { transform: translateZ(0); }
        .month-nav .icon-btn:active { transform: scale(0.9); }

        @keyframes riseIn {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }

        /* stat card entrance + hover (kept separate: animation for entrance, transition for hover) */
        .stat-card {
          opacity: 0;
          transition: transform 0.2s ease, box-shadow 0.25s ease;
        }
        .mounted .stat-card { animation: riseIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .stat-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 4px 8px rgba(58,59,53,0.05), 0 10px 26px rgba(58,59,53,0.09);
        }
        .stat-card .value { transition: color 0.3s ease; }

        /* chart cards entrance + hover */
        .charts-grid .card, .section > .card {
          opacity: 0;
          transition: box-shadow 0.25s ease;
        }
        .mounted .charts-grid .card, .mounted .section > .card {
          animation: riseIn 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .charts-grid .card:hover, .section > .card:hover {
          box-shadow: 0 4px 8px rgba(58,59,53,0.05), 0 10px 26px rgba(58,59,53,0.09);
        }

        /* stone hover */
        .stone { transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.25s ease; }
        .stone:hover { transform: translateY(-4px) scale(1.03); }
        .stone-wave { animation: waveDrift 3.2s ease-in-out infinite; }
        @keyframes waveDrift { 0%, 100% { transform: translateX(-3%); } 50% { transform: translateX(3%); } }

        /* insight entrance + hover */
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(-10px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .insight-item {
          opacity: 0;
          transition: box-shadow 0.2s ease;
        }
        .mounted .insight-item { animation: slideIn 0.5s cubic-bezier(0.22, 1, 0.36, 1) both; }
        .insight-item:hover { box-shadow: 0 4px 8px rgba(58,59,53,0.05), 0 10px 22px rgba(58,59,53,0.08); }
        .insight-dot { transition: transform 0.2s ease; }
        .insight-item:hover .insight-dot { transform: scale(1.3); }

        /* expense rows entrance + hover */
        @keyframes rowIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .expense-row {
          opacity: 0;
          transition: background 0.15s ease;
          border-radius: 8px;
        }
        .mounted .expense-row { animation: rowIn 0.4s ease both; }
        .expense-row:hover { background: var(--surface-2); }
        .expense-dot { transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1); }
        .expense-row:hover .expense-dot { transform: scale(1.1) rotate(-4deg); }

        /* cat chip pop */
        .cat-chip { transition: border-color 0.15s ease, color 0.15s ease, transform 0.15s ease, background 0.15s ease; }
        .cat-chip:hover { background: var(--mist); }
        .cat-chip--active { transform: scale(1.04); }

        /* submit button lift */
        .submit-btn { transition: background 0.15s ease, transform 0.15s ease, box-shadow 0.2s ease; }
        .submit-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 16px rgba(58,59,53,0.18); }
        .submit-btn:active { transform: translateY(0); }

        /* modal entrance */
        .panel {
          animation: panelIn 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        @keyframes panelIn {
          from { opacity: 0; transform: translateY(10px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .close-x { transition: transform 0.2s ease, background 0.15s ease; }
        .close-x:hover { transform: rotate(90deg); }

        /* toast */
        .toast {
          position: fixed; left: 50%; bottom: 28px; z-index: 50;
          background: var(--ink); color: #fff; padding: 12px 20px; border-radius: 999px;
          font-size: 13.5px; font-weight: 500; box-shadow: 0 10px 30px rgba(0,0,0,0.22);
          transform: translate(-50%, 0); opacity: 1;
          animation: toastIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .toast--leaving { opacity: 0; transform: translate(-50%, 10px); transition: opacity 0.3s ease, transform 0.3s ease; }
        @keyframes toastIn {
          from { opacity: 0; transform: translate(-50%, 16px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }

        @media (prefers-reduced-motion: reduce) {
          .app-root *, .app-root *::before, .app-root *::after {
            animation-duration: 0.001ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.001ms !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>

      <div className={'shell' + (mounted ? ' mounted' : '')}>
        <div className="header">
          <div className="brand">
            <div className="brand-mark"><Sprout size={18} /></div>
            <div className="brand-text">
              <h1>Expense Tracker</h1>
              <p>a calm way to keep track</p>
            </div>
          </div>

          <div className="header-actions">
            <div className="month-nav">
              <IconBtn onClick={() => shiftMonth(-1)} label="Previous month"><ChevronLeft size={16} /></IconBtn>
              <span>{monthLabel}</span>
              <IconBtn onClick={() => shiftMonth(1)} label="Next month"><ChevronRight size={16} /></IconBtn>
            </div>
            <IconBtn onClick={() => setShowBudgets(true)} label="Budget settings"><Settings2 size={17} /></IconBtn>
            <IconBtn onClick={() => setShowAdd(true)} label="Add expense">
              <span className="icon-btn icon-btn--primary" style={{ pointerEvents: 'none' }}>
                <Plus size={18} />
              </span>
            </IconBtn>
          </div>
        </div>

        <div className="stat-row">
          <div className="stat-card" style={{ animationDelay: '0ms' }}>
            <div className="label">Spent this month</div>
            <div className="value">{fmt(spentDisplay)}</div>
          </div>
          <div className="stat-card" style={{ animationDelay: '80ms' }}>
            <div className="label">Total budget</div>
            <div className="value">{totalBudget > 0 ? fmt(budgetDisplay) : '\u2014'}</div>
          </div>
          <div className="stat-card" style={{ animationDelay: '160ms' }}>
            <div className="label">Remaining</div>
            <div className={'value' + (totalBudget > 0 ? (remaining < 0 ? ' warn' : ' good') : '')}>
              {totalBudget > 0 ? fmt(remainingDisplay) : '\u2014'}
            </div>
          </div>
        </div>

        <div className="section">
          <h2 className="section-title"><Wallet size={16} /> Category cairns</h2>
          <div className="stone-row">
            {CATEGORIES.map((c, i) => (
              <Stone
                key={c.key}
                cat={c}
                spent={byCategory[c.key] || 0}
                budget={Number(budgets[c.key]) || 0}
                delay={i * 45}
              />
            ))}
          </div>
        </div>

        <div className="section charts-grid">
          <div className="card">
            <h3>Spending through the month</h3>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={dailyTrend} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="roFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8FA894" stopOpacity={0.55} />
                    <stop offset="100%" stopColor="#8FA894" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#DEE2D9" strokeDasharray="3 5" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B6C63' }} axisLine={false} tickLine={false} interval={4} />
                <YAxis tick={{ fontSize: 11, fill: '#6B6C63' }} axisLine={false} tickLine={false} width={46}
                  tickFormatter={(v) => CURRENCY + v} />
                <Tooltip
                  formatter={(v) => [fmt(v), 'Cumulative']}
                  labelFormatter={(l) => 'Day ' + l}
                  contentStyle={{ borderRadius: 10, border: '1px solid #DEE2D9', fontSize: 12.5 }}
                />
                <Area
                  type="monotone" dataKey="cumulative" stroke="#6E8CA0" strokeWidth={2} fill="url(#roFill)"
                  isAnimationActive={true} animationDuration={900} animationEasing="ease-out"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="card">
            <h3>By category</h3>
            {barData.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={barData} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: '#3A3B35' }}
                    axisLine={false} tickLine={false} width={90} />
                  <Tooltip formatter={(v) => [fmt(v), 'Spent']}
                    contentStyle={{ borderRadius: 10, border: '1px solid #DEE2D9', fontSize: 12.5 }} />
                  <Bar
                    dataKey="spent" radius={[0, 6, 6, 0]} barSize={16}
                    isAnimationActive={true} animationDuration={700} animationEasing="ease-out"
                  >
                    {barData.map((d) => <Cell key={d.key} fill={d.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="empty-note">Nothing logged yet this month.</p>
            )}
          </div>
        </div>

        <div className="section">
          <h2 className="section-title">Insights</h2>
          <div className="insights-list">
            {insights.map((ins, i) => (
              <div key={i} className={'insight-item ' + ins.tone} style={{ animationDelay: (i * 70) + 'ms' }}>
                <span className="insight-dot" />
                <span>{ins.text}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="section">
          <h2 className="section-title">Recent expenses</h2>
          <div className="card">
            {recent.length > 0 ? (
              <div className="expense-list">
                {recent.map((e, i) => {
                  const cat = CAT_MAP[e.category] || CAT_MAP.other;
                  const { Icon } = cat;
                  return (
                    <div className="expense-row" key={e.id} style={{ animationDelay: Math.min(i * 35, 350) + 'ms' }}>
                      <div className="expense-dot" style={{ background: cat.color }}>
                        <Icon size={14} />
                      </div>
                      <div className="expense-info">
                        <div className="expense-note">{e.note || cat.label}</div>
                        <div className="expense-meta">
                          {cat.label} \u00b7 {new Date(e.date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </div>
                      </div>
                      <span className="expense-amount mono">{fmt(e.amount)}</span>
                      <button className="expense-del" onClick={() => handleDelete(e.id)} aria-label="Delete expense">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="empty-note">Nothing here yet. Add your first expense to start the month.</p>
            )}
          </div>
        </div>
      </div>

      {showAdd && (
        <div className="overlay" onClick={() => setShowAdd(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <h3>Add an expense</h3>
              <button className="close-x" onClick={() => setShowAdd(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <form onSubmit={handleAddExpense}>
              <div className="field">
                <label>Amount</label>
                <input
                  type="number" min="0" step="0.01" placeholder="0.00"
                  value={form.amount}
                  onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))}
                  autoFocus
                />
              </div>
              <div className="field">
                <label>Category</label>
                <div className="cat-grid">
                  {CATEGORIES.map(c => {
                    const { Icon } = c;
                    return (
                      <div
                        key={c.key}
                        className={'cat-chip' + (form.category === c.key ? ' cat-chip--active' : '')}
                        onClick={() => setForm(f => ({ ...f, category: c.key }))}
                      >
                        <Icon size={16} color={form.category === c.key ? c.color : '#6B6C63'} />
                        {c.label}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="field">
                <label>Note (optional)</label>
                <input
                  type="text" placeholder="e.g. Weekly groceries"
                  value={form.note}
                  onChange={(e) => setForm(f => ({ ...f, note: e.target.value }))}
                />
              </div>
              <div className="field">
                <label>Date</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm(f => ({ ...f, date: e.target.value }))}
                />
              </div>
              <button className="submit-btn" type="submit">Add expense</button>
            </form>
          </div>
        </div>
      )}

      {showBudgets && (
        <div className="overlay" onClick={() => setShowBudgets(false)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <div className="panel-head">
              <h3>Monthly budgets</h3>
              <button className="close-x" onClick={() => setShowBudgets(false)} aria-label="Close"><X size={18} /></button>
            </div>
            {CATEGORIES.map(c => {
              const { Icon } = c;
              return (
                <div className="budget-row" key={c.key}>
                  <div className="cat-label"><Icon size={15} color={c.color} /> {c.label}</div>
                  <input
                    type="number" min="0" placeholder="0"
                    value={budgets[c.key] || ''}
                    onChange={(e) => handleBudgetChange(c.key, e.target.value)}
                  />
                </div>
              );
            })}
            <button className="submit-btn" onClick={() => setShowBudgets(false)} type="button">Done</button>
          </div>
        </div>
      )}

      {toast && (
        <div className={'toast' + (toast.leaving ? ' toast--leaving' : '')}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
