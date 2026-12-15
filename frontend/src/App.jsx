import { useRef, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import AppShell from './components/AppShell';
import Toast from './components/Toast';
import Overview from './pages/Overview';
import Accounts from './pages/Accounts';
import Contacts from './pages/Contacts';
import Tasks from './pages/Tasks';
import TaskDetail from './pages/TaskDetail';
import Activity from './pages/Signals';
import AccountDetail from './pages/AccountDetail';
import ContactDetail from './pages/ContactDetail';
import Login from './pages/Login';
import ProtectedRoute from './auth/ProtectedRoute';

export default function App() {
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const notify = message => { setToast(message); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 3600); };
  return <><Routes>
    <Route path="/login" element={<Login/>}/>
    <Route element={<ProtectedRoute/>}>
      <Route element={<AppShell onToast={notify}/> }>
        <Route path="/" element={<Overview onToast={notify}/>} />
        <Route path="/accounts" element={<Accounts onToast={notify}/>} />
        <Route path="/contacts" element={<Contacts onToast={notify}/>} />
        <Route path="/contacts/:id" element={<ContactDetail onToast={notify}/>} />
        <Route path="/activity" element={<Activity onToast={notify}/>} />
        <Route path="/accounts/:id" element={<AccountDetail onToast={notify}/>} />
        <Route path="/tasks" element={<Tasks onToast={notify}/>} />
        <Route path="/tasks/:id" element={<TaskDetail/>} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes><Toast message={toast} onClose={()=>setToast('')}/></>;
}
