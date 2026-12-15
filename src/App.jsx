import { useState, useEffect } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import {
  collection, addDoc, query, where, onSnapshot, deleteDoc, doc, setDoc, getDoc
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { Chart as ChartJS, ArcElement, Tooltip, Legend, BarElement, CategoryScale, LinearScale } from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';
import './App.css';

ChartJS.register(ArcElement, Tooltip, Legend, BarElement, CategoryScale, LinearScale);

function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [regName, setRegName] = useState('');
  const [regRole, setRegRole] = useState('Отец');
  const [regFamily, setRegFamily] = useState('');
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'

  const [transactions, setTransactions] = useState([]);
  const [members, setMembers] = useState([]);
  const [limits, setLimits] = useState({});
  const [activeTab, setActiveTab] = useState('profile');
  const [modal, setModal] = useState(null);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({ amount: '', category: 'Зарплата' });
  const [limitForm, setLimitForm] = useState({ category: 'Еда', amount: '' });

  const [filterType, setFilterType] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterMember, setFilterMember] = useState('all');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user) return;
    let unsubT, unsubM, unsubL;

    const loadProfile = async () => {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        const data = snap.data();
        setProfile(data);
        const familyId = data.familyId;

        const qT = query(collection(db, 'transactions'), where('familyId', '==', familyId));
        unsubT = onSnapshot(qT, (s) => setTransactions(s.docs.map(d => ({ id: d.id, ...d.data() }))));

        const qM = query(collection(db, 'users'), where('familyId', '==', familyId));
        unsubM = onSnapshot(qM, (s) => setMembers(s.docs.map(d => ({ id: d.id, ...d.data() }))));

        const qL = query(collection(db, 'limits'), where('familyId', '==', familyId));
        unsubL = onSnapshot(qL, (s) => {
          const lim = {};
          s.docs.forEach(d => { lim[d.data().category] = d.data().amount; });
          setLimits(lim);
        });
      }
    };
    loadProfile();

    return () => { if (unsubT) unsubT(); if (unsubM) unsubM(); if (unsubL) unsubL(); };
  }, [user]);

  const register = async () => {
    if (!email || !pass) {
      alert('Введите email и пароль');
      return;
    }
    if (!regName.trim()) {
      alert('Введите имя (например, Михаил)');
      return;
    }
    if (!regFamily.trim()) {
      alert('Введите код семьи (например, ivanov-2024)');
      return;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      await setDoc(doc(db, 'users', cred.user.uid), {
        name: regName.trim(),
        role: regRole,
        familyId: regFamily.trim().toLowerCase(),
        email: email
      });
    } catch (e) {
      alert(e.message);
    }
  };

  const login = async () => {
    if (!email || !pass) {
      alert('Введите email и пароль');
      return;
    }
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (e) {
      alert(e.message);
    }
  };

  const addTransaction = async (type) => {
    if (!form.amount || !profile) return;
    await addDoc(collection(db, 'transactions'), {
      familyId: profile.familyId,
      userId: user.uid,
      userName: profile.name,
      type,
      category: form.category,
      amount: Number(form.amount),
      date: new Date().toISOString()
    });
    setForm({ ...form, amount: '' });
    setModal(null);
  };

  const deleteTransaction = async (id) => {
    await deleteDoc(doc(db, 'transactions', id));
  };

  const setLimit = async () => {
    if (!limitForm.amount || !profile) return;
    await setDoc(doc(db, 'limits', `${profile.familyId}_${limitForm.category}`), {
      familyId: profile.familyId,
      category: limitForm.category,
      amount: Number(limitForm.amount)
    });
    setLimitForm({ ...limitForm, amount: '' });
  };

  const exportCSV = () => {
    if (transactions.length === 0) {
      alert('Нет данных для экспорта');
      return;
    }
    let csv = 'Дата;Пользователь;Тип;Категория;Сумма\n';
    transactions.forEach(t => {
      const date = t.date.slice(0, 10);
      const userName = t.userName || '—';
      const type = t.type === 'income' ? 'Доход' : 'Расход';
      const category = t.category;
      const amount = t.amount;
      csv += `${date};${userName};${type};${category};${amount}\n`;
    });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'budget_report.csv';
    a.click();
  };

  if (loading) return <p>Загрузка...</p>;

  if (!user) {
    return (
      <div className="login-page">
        <h2 className="auth-title">Бюджет семьи</h2>

        <div className="auth-tabs">
          <button
            className={authMode === 'login' ? 'auth-tab active' : 'auth-tab'}
            onClick={() => setAuthMode('login')}
          >
            Вход
          </button>
          <button
            className={authMode === 'register' ? 'auth-tab active' : 'auth-tab'}
            onClick={() => setAuthMode('register')}
          >
            Регистрация
          </button>
        </div>

        {authMode === 'login' && (
          <div className="auth-form">
            <label>Email</label>
            <input
              type="email"
              placeholder="example@mail.ru"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
            <label>Пароль</label>
            <input
              type="password"
              placeholder="••••••"
              value={pass}
              onChange={e => setPass(e.target.value)}
            />
            <button onClick={login}>Войти</button>
          </div>
        )}

        {authMode === 'register' && (
          <div className="auth-form">
            <label>Email</label>
            <input
              type="email"
              placeholder="example@mail.ru"
              value={email}
              onChange={e => setEmail(e.target.value)}
            />
            <label>Пароль</label>
            <input
              type="password"
              placeholder="Минимум 6 символов"
              value={pass}
              onChange={e => setPass(e.target.value)}
            />
            <label>Ваше имя</label>
            <input
              type="text"
              placeholder="Михаил"
              value={regName}
              onChange={e => setRegName(e.target.value)}
            />
            <label>Кто вы в семье?</label>
            <select value={regRole} onChange={e => setRegRole(e.target.value)}>
              <option>Отец</option>
              <option>Мать</option>
              <option>Сын</option>
              <option>Дочь</option>
              <option>Дедушка</option>
              <option>Бабушка</option>
            </select>
            <label>Код семьи</label>
            <input
              type="text"
              placeholder="ivanov-2024"
              value={regFamily}
              onChange={e => setRegFamily(e.target.value)}
            />
            <button onClick={register}>Зарегистрироваться</button>
          </div>
        )}
      </div>
    );
  }

  const sortByDateDesc = (arr) => [...arr].sort((a, b) => new Date(b.date) - new Date(a.date));

  const applyFilters = (list) => {
    return list.filter(t => {
      if (filterType !== 'all' && t.type !== filterType) return false;
      if (filterCategory !== 'all' && t.category !== filterCategory) return false;
      if (filterMember !== 'all' && t.userId !== filterMember) return false;
      return true;
    });
  };

  const myTransactions = sortByDateDesc(transactions.filter(t => t.userId === user.uid));
  const myIncome = myTransactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const myExpense = myTransactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const myBalance = myIncome - myExpense;

  const incomeAll = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expenseAll = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const balanceAll = incomeAll - expenseAll;

  const expenseByCategory = {};
  transactions.filter(t => t.type === 'expense').forEach(t => {
    expenseByCategory[t.category] = (expenseByCategory[t.category] || 0) + t.amount;
  });

  const chartData = {
    labels: Object.keys(expenseByCategory),
    datasets: [{
      data: Object.values(expenseByCategory),
      backgroundColor: ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899']
    }]
  };

  const membersChartData = {
    labels: members.map(m => m.name),
    datasets: [
      {
        label: 'Доходы',
        data: members.map(m => transactions.filter(t => t.userId === m.id && t.type === 'income').reduce((s, t) => s + t.amount, 0)),
        backgroundColor: '#10b981'
      },
      {
        label: 'Расходы',
        data: members.map(m => transactions.filter(t => t.userId === m.id && t.type === 'expense').reduce((s, t) => s + t.amount, 0)),
        backgroundColor: '#ef4444'
      }
    ]
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <h1 className="logo">Бюджет семьи</h1>
        {profile && (
          <div className="profile-box">
            <div className="profile-avatar">{profile.name[0]}</div>
            <div>
              <div className="profile-name">{profile.name}</div>
              <div className="profile-role">{profile.role}</div>
            </div>
          </div>
        )}
        <div className="family-code">Семья: {profile?.familyId}</div>
        <button className="btn-csv" onClick={exportCSV}>Скачать CSV</button>
        <button className="btn-logout" onClick={() => signOut(auth)}>Выйти</button>
      </aside>

      <main className="content">
        <nav className="tabs">
          <button className={activeTab === 'profile' ? 'tab active' : 'tab'} onClick={() => setActiveTab('profile')}>Профиль</button>
          <button className={activeTab === 'family' ? 'tab active' : 'tab'} onClick={() => setActiveTab('family')}>Семья</button>
          <button className={activeTab === 'general' ? 'tab active' : 'tab'} onClick={() => setActiveTab('general')}>Общее</button>
        </nav>

        {activeTab === 'profile' && (
          <section>
            <h2>Личный профиль: {profile?.name} ({profile?.role})</h2>
            <div className="cards">
              <div className="card income">Доход: {myIncome} ₽</div>
              <div className="card expense">Расход: {myExpense} ₽</div>
              <div className="card balance">Баланс: {myBalance} ₽</div>
            </div>
            <div className="actions">
              <button onClick={() => { setModal('income'); setForm({ amount: '', category: 'Зарплата' }); }}>+ Доход</button>
              <button onClick={() => { setModal('expense'); setForm({ amount: '', category: 'Еда' }); }}>+ Расход</button>
            </div>

            <h3>Мои операции</h3>
            <div className="filters">
              <select value={filterType} onChange={e => setFilterType(e.target.value)}>
                <option value="all">Все типы</option>
                <option value="income">Только доходы</option>
                <option value="expense">Только расходы</option>
              </select>
              <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
                <option value="all">Все категории</option>
                <option>Зарплата</option>
                <option>Стипендия</option>
                <option>Пенсия</option>
                <option>Еда</option>
                <option>Транспорт</option>
                <option>ЖКХ</option>
                <option>Прочее</option>
              </select>
            </div>
            <ul>
              {applyFilters(myTransactions).map(t => (
                <li key={t.id} className="tx-row">
                  <span>{t.date.slice(0, 10)} | {t.type === 'income' ? '+' : '-'}{t.amount} ₽ | {t.category}</span>
                  <button onClick={() => deleteTransaction(t.id)}>Удалить</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {activeTab === 'family' && (
          <section>
            <h2>Семья: {profile?.familyId}</h2>
            <h3>Члены семьи</h3>
            <ul>
              {members.map(m => {
                const inc = transactions.filter(t => t.userId === m.id && t.type === 'income').reduce((s, t) => s + t.amount, 0);
                const exp = transactions.filter(t => t.userId === m.id && t.type === 'expense').reduce((s, t) => s + t.amount, 0);
                return (
                  <li key={m.id} className="member-row">
                    <strong>{m.name}</strong> ({m.role}) — Доход: {inc} ₽ | Расход: {exp} ₽
                  </li>
                );
              })}
            </ul>
            <h3>Диаграмма по членам семьи</h3>
            {members.length > 0 && <Bar data={membersChartData} />}
          </section>
        )}

        {activeTab === 'general' && (
          <section>
            <h2>Общий баланс семьи</h2>
            <div className="cards">
              <div className="card income">Доход: {incomeAll} ₽</div>
              <div className="card expense">Расход: {expenseAll} ₽</div>
              <div className="card balance">Баланс: {balanceAll} ₽</div>
            </div>

            <h3>Лимиты бюджета</h3>
            <div className="limits-form">
              <select value={limitForm.category} onChange={e => setLimitForm({ ...limitForm, category: e.target.value })}>
                <option>Еда</option>
                <option>Транспорт</option>
                <option>ЖКХ</option>
                <option>Прочее</option>
              </select>
              <input type="number" placeholder="Лимит" value={limitForm.amount} onChange={e => setLimitForm({ ...limitForm, amount: e.target.value })} />
              <button onClick={setLimit}>Установить</button>
            </div>
            <ul>
              {Object.entries(limits).map(([cat, lim]) => {
                const spent = expenseByCategory[cat] || 0;
                const percent = Math.min(100, (spent / lim) * 100);
                return (
                  <li key={cat} className="limit-row">
                    <span>{cat}: {spent} из {lim} ({percent.toFixed(1)}%)</span>
                    <div className="progress-bar"><div className="progress-fill" style={{ width: `${percent}%` }} /></div>
                  </li>
                );
              })}
            </ul>

            <h3>Расходы по категориям</h3>
            {Object.keys(expenseByCategory).length > 0 && <Pie data={chartData} />}

            <h3>Лента операций</h3>
            <div className="filters">
              <select value={filterType} onChange={e => setFilterType(e.target.value)}>
                <option value="all">Все типы</option>
                <option value="income">Только доходы</option>
                <option value="expense">Только расходы</option>
              </select>
              <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
                <option value="all">Все категории</option>
                <option>Зарплата</option>
                <option>Стипендия</option>
                <option>Пенсия</option>
                <option>Еда</option>
                <option>Транспорт</option>
                <option>ЖКХ</option>
                <option>Прочее</option>
              </select>
              <select value={filterMember} onChange={e => setFilterMember(e.target.value)}>
                <option value="all">Все члены семьи</option>
                {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <ul>
              {sortByDateDesc(applyFilters(transactions)).map(t => (
                <li key={t.id} className="tx-row">
                  <span>{t.date.slice(0, 10)} | {t.userName} | {t.type === 'income' ? '+' : '-'}{t.amount} ₽ | {t.category}</span>
                  <button onClick={() => deleteTransaction(t.id)}>Удалить</button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {modal && (
          <div className="modal-overlay" onClick={() => setModal(null)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <h3>{modal === 'income' ? 'Добавить доход' : 'Добавить расход'}</h3>
              {modal === 'income' ? (
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                  <option>Зарплата</option>
                  <option>Стипендия</option>
                  <option>Пенсия</option>
                  <option>Прочее</option>
                </select>
              ) : (
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                  <option>Еда</option>
                  <option>Транспорт</option>
                  <option>ЖКХ</option>
                  <option>Прочее</option>
                </select>
              )}
              <input type="number" placeholder="Сумма" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
              <div className="modal-actions">
                <button onClick={() => addTransaction(modal)}>Добавить</button>
                <button className="btn-cancel" onClick={() => setModal(null)}>Отмена</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;