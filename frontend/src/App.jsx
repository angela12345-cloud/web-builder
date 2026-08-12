import React, { useState, useEffect } from 'react'
import axios from 'axios'
import './App.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3001'

export default function App(){
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [token,setToken] = useState(null)
  const [user, setUser] = useState(null)
  const [wallet,setWallet] = useState(null)
  const [kycStatus,setKycStatus] = useState(null)
  const [kycName,setKycName] = useState('')
  const [kycLast4,setKycLast4] = useState('')
  const [transactions, setTransactions] = useState([])
  const [jobs, setJobs] = useState([])
  const [earnings, setEarnings] = useState([])
  const [loading, setLoading] = useState(false)

  async function register(){
    try {
      const res = await axios.post(API + '/api/auth/register', { email, password })
      setToken(res.data.token)
      await fetchUserData(res.data.token)
    } catch (e) {
      alert('Registration failed: ' + e.response?.data?.error)
    }
  }
  
  async function login(){
    try {
      const res = await axios.post(API + '/api/auth/login', { email, password })
      setToken(res.data.token)
      await fetchUserData(res.data.token)
    } catch (e) {
      alert('Login failed: ' + e.response?.data?.error)
    }
  }
  
  async function fetchUserData(t){
    try {
      const res = await axios.get(API + '/api/users/me', { headers: { Authorization: 'Bearer ' + t } })
      setUser(res.data.user)
      setWallet(res.data.wallet)
      setKycStatus(res.data.user.kyc_status || 'unsubmitted')
      await loadTransactions(t)
    } catch (e) {
      console.error('fetch user failed', e)
    }
  }
  
  async function loadTransactions(t){
    try {
      const res = await axios.get(API + '/api/transactions', { headers: { Authorization: 'Bearer ' + t } })
      setTransactions(res.data)
    } catch (e) {
      console.error('load transactions failed', e)
    }
  }
  
  async function loadEarnings(t){
    try {
      const res = await axios.get(API + '/api/admin/transactions', { headers: { Authorization: 'Bearer ' + t } })
      setEarnings(res.data)
    } catch (e) {
      console.error('load earnings failed', e)
    }
  }
  
  async function loadJobs(t){
    try {
      const res = await axios.get(API + '/api/admin/jobs', { headers: { Authorization: 'Bearer ' + t } })
      setJobs(res.data)
    } catch (e) {
      console.error('load jobs failed', e)
    }
  }

  async function submitKyc(){
    try {
      const res = await axios.post(API + '/api/kyc/submit', { fullName: kycName, ssnLast4: kycLast4 }, { headers: { Authorization: 'Bearer ' + token } })
      setKycStatus(res.data.kyc)
      setKycName('')
      setKycLast4('')
      alert('KYC submitted successfully!')
    } catch (e) {
      alert('KYC submission failed: ' + e.response?.data?.error)
    }
  }
  
  async function toggleAutoInvest(enabled){
    try {
      const res = await axios.post(API + '/api/wallet/auto-invest', { enabled }, { headers: { Authorization: 'Bearer ' + token } })
      setWallet(res.data)
    } catch (e) {
      alert('Toggle failed: ' + e.response?.data?.error)
    }
  }
  
  async function simulateRoundup(){
    try {
      setLoading(true)
      const res = await axios.post(API + '/api/roundup', { amount: 427 }, { headers: { Authorization: 'Bearer ' + token } })
      setWallet(res.data.wallet)
      await loadTransactions(token)
    } catch (e) {
      alert('Roundup failed: ' + e.response?.data?.error)
    } finally {
      setLoading(false)
    }
  }

  async function invest(){
    if(!wallet || wallet.balance <= 0) {
      alert('No balance to invest')
      return
    }
    try {
      setLoading(true)
      const res = await axios.post(API + '/api/invest', { amount: wallet.balance }, { headers: { Authorization: 'Bearer ' + token } })
      setWallet(res.data)
      await loadTransactions(token)
    } catch (e) {
      alert('Invest failed: ' + e.response?.data?.error)
    } finally {
      setLoading(false)
    }
  }
  
  async function withdraw(amount){
    try {
      setLoading(true)
      const res = await axios.post(API + '/api/wallet/withdraw', { amount }, { headers: { Authorization: 'Bearer ' + token } })
      setWallet(res.data)
      await loadTransactions(token)
    } catch (e) {
      alert('Withdraw failed: ' + e.response?.data?.error)
    } finally {
      setLoading(false)
    }
  }

  async function createJob(){
    const name = document.getElementById('jobName')?.value
    const interval_seconds = Number(document.getElementById('jobInterval')?.value)
    const percent = Number(document.getElementById('jobPercent')?.value)
    
    if (!name || !interval_seconds || !percent) {
      alert('All fields required')
      return
    }
    
    try {
      await axios.post(API + '/api/admin/jobs', { name, interval_seconds, percent }, { headers: { Authorization: 'Bearer ' + token } })
      document.getElementById('jobName').value = ''
      document.getElementById('jobInterval').value = ''
      document.getElementById('jobPercent').value = ''
      await loadJobs(token)
    } catch (e) {
      alert('Job creation failed: ' + e.response?.data?.error)
    }
  }
  
  async function runJob(jobId){
    try {
      await axios.post(API + `/api/admin/jobs/${jobId}/run`, {}, { headers: { Authorization: 'Bearer ' + token } })
      await loadJobs(token)
      await loadEarnings(token)
    } catch (e) {
      alert('Job run failed: ' + e.response?.data?.error)
    }
  }
  
  function logout(){
    setToken(null)
    setUser(null)
    setWallet(null)
    setEmail('')
    setPassword('')
  }
  
  function formatCents(cents){
    return '$' + (cents / 100).toFixed(2)
  }

  if (!token) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <h1>Micro Invest MVP</h1>
          <p>Automated round-up investing</p>
          <div className="form-group">
            <input 
              placeholder="Email" 
              value={email} 
              onChange={e=>setEmail(e.target.value)}
              onKeyPress={e => e.key === 'Enter' && login()}
            />
            <input 
              placeholder="Password" 
              type="password" 
              value={password} 
              onChange={e=>setPassword(e.target.value)}
              onKeyPress={e => e.key === 'Enter' && login()}
            />
          </div>
          <div className="button-group">
            <button onClick={login} className="btn-primary">Login</button>
            <button onClick={register} className="btn-secondary">Register</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="app-container">
      <header className="header">
        <div className="header-content">
          <h1>Micro Invest</h1>
          <div className="user-info">
            <span>{user?.email}</span>
            <button onClick={logout} className="btn-logout">Logout</button>
          </div>
        </div>
      </header>

      <main className="main-content">
        
        <section className="dashboard-section">
          <h2>Your Wallet</h2>
          <div className="wallet-cards">
            <div className="card">
              <h3>Available Balance</h3>
              <p className="amount">{wallet ? formatCents(wallet.balance) : '—'}</p>
              <div className="card-actions">
                <button onClick={() => invest()} disabled={loading} className="btn-primary">
                  {loading ? 'Processing...' : 'Invest All'}
                </button>
                <button onClick={() => simulateRoundup()} disabled={loading} className="btn-secondary">
                  {loading ? 'Processing...' : 'Simulate Purchase'}
                </button>
              </div>
            </div>
            <div className="card">
              <h3>Invested Amount</h3>
              <p className="amount">{wallet ? formatCents(wallet.invested) : '—'}</p>
              <p className="note">Growing with auto-earnings</p>
            </div>
            <div className="card">
              <h3>Auto-Invest</h3>
              <p className="status">{wallet?.auto_invest ? '✓ Enabled' : '✗ Disabled'}</p>
              <div className="card-actions">
                <button 
                  onClick={() => toggleAutoInvest(!wallet?.auto_invest)} 
                  className={wallet?.auto_invest ? 'btn-secondary' : 'btn-primary'}
                >
                  {wallet?.auto_invest ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="dashboard-section">
          <h2>KYC Verification</h2>
          <div className="card">
            <p>Status: <strong>{kycStatus === 'verified' ? '✓ Verified' : '⚠ ' + kycStatus}</strong></p>
            {kycStatus !== 'verified' && (
              <div className="form-group">
                <input 
                  placeholder="Full Name" 
                  value={kycName} 
                  onChange={e=>setKycName(e.target.value)} 
                />
                <input 
                  placeholder="SSN Last 4" 
                  value={kycLast4} 
                  onChange={e=>setKycLast4(e.target.value)} 
                />
                <button onClick={submitKyc} className="btn-primary">Submit KYC</button>
              </div>
            )}
          </div>
        </section>

        <section className="dashboard-section">
          <h2>Transaction History</h2>
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length === 0 ? (
                  <tr><td colSpan="3" style={{textAlign: 'center', padding: '20px'}}>No transactions yet</td></tr>
                ) : (
                  transactions.map(tx => (
                    <tr key={tx.id}>
                      <td>{new Date(tx.created_at).toLocaleDateString()}</td>
                      <td><span className={'type-badge type-' + tx.type}>{tx.type}</span></td>
                      <td className={tx.amount > 0 ? 'positive' : 'negative'}>{formatCents(tx.amount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {user?.email === 'admin@example.com' && (
          <>
            <section className="admin-section">
              <h2>🔧 Admin Panel</h2>
              
              <div className="admin-subsection">
                <h3>Scheduled Jobs</h3>
                <div className="form-group">
                  <input id="jobName" placeholder="Job name" />
                  <input id="jobInterval" placeholder="Interval (seconds)" type="number" />
                  <input id="jobPercent" placeholder="Earnings % per run" type="number" step="0.1" />
                  <button onClick={createJob} className="btn-primary">Create Job</button>
                </div>
                <button onClick={() => loadJobs(token)} className="btn-secondary">Refresh Jobs</button>
                
                <div className="jobs-list">
                  {jobs.length === 0 ? (
                    <p>No jobs created yet</p>
                  ) : (
                    jobs.map(job => (
                      <div key={job.id} className="job-card">
                        <div>
                          <strong>{job.name}</strong>
                          <p>Every {job.interval_seconds}s • {job.percent}% earnings</p>
                          <p className="small">Next run: {new Date(job.next_run).toLocaleString()}</p>
                        </div>
                        <button onClick={() => runJob(job.id)} className="btn-small">Run Now</button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="admin-subsection">
                <h3>Earnings History</h3>
                <button onClick={() => loadEarnings(token)} className="btn-secondary">Load Earnings</button>
                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>User ID</th>
                        <th>Date</th>
                        <th>Amount Earned</th>
                      </tr>
                    </thead>
                    <tbody>
                      {earnings.length === 0 ? (
                        <tr><td colSpan="3" style={{textAlign: 'center', padding: '20px'}}>No earnings yet</td></tr>
                      ) : (
                        earnings.slice(0, 20).map(tx => (
                          <tr key={tx.id}>
                            <td>{tx.user_id.substring(0, 8)}...</td>
                            <td>{new Date(tx.created_at).toLocaleDateString()}</td>
                            <td className="positive">{formatCents(tx.amount)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </>
        )}

      </main>
    </div>
  )
}
