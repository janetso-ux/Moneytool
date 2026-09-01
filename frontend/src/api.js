import axios from 'axios'

const client = axios.create({ baseURL: '/api' })

// ---------- Holdings ----------
export const listHoldings = () => client.get('/holdings').then((r) => r.data)
export const createHolding = (payload) => client.post('/holdings', payload).then((r) => r.data)
export const updateHolding = (id, payload) => client.put(`/holdings/${id}`, payload).then((r) => r.data)
export const deleteHolding = (id) => client.delete(`/holdings/${id}`)

// ---------- Dashboard / prices ----------
export const getDashboard = () => client.get('/dashboard').then((r) => r.data)
export const refreshPrices = (force = false) =>
  client.post(`/prices/refresh?force=${force}`).then((r) => r.data)

// ---------- Reports ----------
export const listReports = (holdingId) =>
  client.get(`/holdings/${holdingId}/reports`).then((r) => r.data)
export const createReportFromText = (holdingId, rawText) =>
  client.post(`/holdings/${holdingId}/reports`, { raw_text: rawText }).then((r) => r.data)
export const createReportFromFile = (holdingId, file) => {
  const formData = new FormData()
  formData.append('file', file)
  return client
    .post(`/holdings/${holdingId}/reports/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    .then((r) => r.data)
}
export const analyzeArchivedReport = (holdingId, reportId) =>
  client.post(`/holdings/${holdingId}/reports/${reportId}/analyze`).then((r) => r.data)

// ---------- Portfolio ----------
export const getPortfolioSummary = () => client.get('/portfolio/summary').then((r) => r.data)
export const getPortfolioHistory = () => client.get('/portfolio/history').then((r) => r.data)
export const createSnapshot = () => client.post('/portfolio/snapshot').then((r) => r.data)
export const getPortfolioAnalysis = (benchmark = 'SPY', refreshMetadata = false) =>
  client
    .get('/portfolio/analysis', { params: { benchmark, refresh_metadata: refreshMetadata } })
    .then((r) => r.data)
export const exportCsvUrl = '/api/portfolio/export'
export const importCsv = (file) => {
  const formData = new FormData()
  formData.append('file', file)
  return client
    .post('/portfolio/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    .then((r) => r.data)
}

export function apiErrorMessage(err) {
  return err?.response?.data?.detail || err?.message || 'Something went wrong'
}
