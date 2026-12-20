import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Agents from './pages/Agents'
import Analytics from './pages/Analytics'
import BuildingMonitor from './pages/BuildingMonitor'
import Events from './pages/Events'
import Overview from './pages/Overview'
import Settings from './pages/Settings'
import Studio from './pages/Studio'
import { StoreProvider } from './store'

export default function App() {
  return (
    <StoreProvider>
      <Layout>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/building" element={<BuildingMonitor />} />
          <Route path="/agents" element={<Agents />} />
          <Route path="/studio" element={<Studio />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/events" element={<Events />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </StoreProvider>
  )
}
