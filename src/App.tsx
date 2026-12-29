import { lazy, Suspense, useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import DataHighlights from './components/DataHighlights'

const EnhancedSearchInterface = lazy(() => import('./components/EnhancedSearchInterface'))
const AwardeePage = lazy(() => import('./components/AwardeePage'))
const OrganizationPage = lazy(() => import('./components/OrganizationPage'))
const LocationPage = lazy(() => import('./components/LocationPage'))
const CategoryPage = lazy(() => import('./components/CategoryPage'))
const ContractorsPage = lazy(() => import('./components/ContractorsPage'))
const OrganizationsListPage = lazy(() => import('./components/OrganizationsListPage'))
const LocationsListPage = lazy(() => import('./components/LocationsListPage'))
const CategoriesListPage = lazy(() => import('./components/CategoriesListPage'))
const BIRDashboard = lazy(() => import('./components/BIRDashboard'))
const TreasuryOverview = lazy(() => import('./components/TreasuryOverview'))
const TreasuryByYear = lazy(() => import('./components/TreasuryByYear'))
const TreasuryAllTime = lazy(() => import('./components/TreasuryAllTime'))
const BudgetBrowser = lazy(() => import('./components/budget/BudgetBrowser'))
const DepartmentsListPage = lazy(() => import('./components/budget/DepartmentsListPage'))
const DepartmentPage = lazy(() => import('./components/budget/DepartmentPage'))
const AgencyPage = lazy(() => import('./components/budget/AgencyPage'))
const ObjectDetailPage = lazy(() => import('./components/budget/ObjectDetailPage'))
const RegionalPage = lazy(() => import('./components/budget/RegionalPage'))
const AllocationsPage = lazy(() => import('./components/budget/AllocationsPage'))
const SearchPage = lazy(() => import('./components/budget/SearchPage'))
const DPWHBrowser = lazy(() => import('./components/dpwh/DPWHBrowser'))
const DPWHOverview = lazy(() => import('./components/dpwh/DPWHOverview'))
const DPWHCategoriesPage = lazy(() => import('./components/dpwh/DPWHCategoriesPage'))
const DPWHRegionsPage = lazy(() => import('./components/dpwh/DPWHRegionsPage'))
const DPWHProvincesPage = lazy(() => import('./components/dpwh/DPWHProvincesPage'))
const DPWHCategoryPage = lazy(() => import('./components/dpwh/DPWHCategoryPage'))
const DPWHRegionPage = lazy(() => import('./components/dpwh/DPWHRegionPage'))
const DPWHProvincePage = lazy(() => import('./components/dpwh/DPWHProvincePage'))
const DPWHContractorsPage = lazy(() => import('./components/dpwh/DPWHContractorsPage'))
const DPWHContractorPage = lazy(() => import('./components/dpwh/DPWHContractorPage'))
const DPWHContractorProjectsPage = lazy(() => import('./components/dpwh/DPWHContractorProjectsPage'))
const DPWHProjectPage = lazy(() => import('./components/dpwh/DPWHProjectPage'))
const LoansOverview = lazy(() => import('./components/loans/LoansOverview'))
const LoansBrowser = lazy(() => import('./components/loans/LoansBrowser'))
const LoanRegionsPage = lazy(() => import('./components/loans/LoanRegionsPage'))
const LoanProjectPage = lazy(() => import('./components/loans/LoanProjectPage'))

const OCDSNetworkGraph = lazy(() => import('./components/network/OCDSNetworkGraph'))

function NetworkRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/universe${search}`} replace />
}

function ScrollToPage() {
  const { pathname, hash, key } = useLocation()
  const anchorKey = hash ? key : null
  const action = useNavigationType()
  const previous = useRef('')

  useEffect(() => {
    if (hash === '#sources') {
      const sources = document.getElementById('sources')
      sources?.scrollIntoView()
      sources?.focus({ preventScroll: true })
    } else if (action !== 'POP' && !hash && previous.current !== pathname) {
      window.scrollTo(0, 0)
    }
    previous.current = pathname + hash
  }, [pathname, hash, action, anchorKey])
  return null
}

function App() {
  return (
    <BrowserRouter>
      <ScrollToPage />
      <Suspense fallback={<div role="status" className="page-width py-10 text-ed-navy">Loading records…</div>}>
        <Routes>
          <Route path="/" element={<DataHighlights />} />
          <Route path="/procurement" element={<EnhancedSearchInterface />} />
          <Route path="/bir" element={<BIRDashboard />} />
          <Route path="/treasury" element={<TreasuryOverview />} />
          <Route path="/treasury/alltime" element={<TreasuryAllTime />} />
          <Route path="/treasury/year/:year" element={<TreasuryByYear />} />
          <Route path="/budget" element={<BudgetBrowser />} />
          <Route path="/budget/:year/departments" element={<DepartmentsListPage />} />
          <Route path="/budget/:year/departments/:slug" element={<DepartmentPage />} />
          <Route path="/budget/:year/departments/:deptSlug/agencies/:agencySlug" element={<AgencyPage />} />
          <Route path="/budget/:year/departments/:deptSlug/:agencySlug/objects/:objectSlug" element={<ObjectDetailPage />} />
          <Route path="/budget/:year/regional" element={<RegionalPage />} />
          <Route path="/budget/:year/allocations" element={<AllocationsPage />} />

          <Route path="/budget/regional" element={<RegionalPage />} />
          <Route path="/budget/search" element={<SearchPage />} />
          <Route path="/dpwh" element={<DPWHBrowser />} />
          <Route path="/dpwh/overview" element={<DPWHOverview />} />
          <Route path="/dpwh/categories" element={<DPWHCategoriesPage />} />
          <Route path="/dpwh/categories/:slug" element={<DPWHCategoryPage />} />
          <Route path="/dpwh/regions" element={<DPWHRegionsPage />} />
          <Route path="/dpwh/regions/:slug" element={<DPWHRegionPage />} />
          <Route path="/dpwh/provinces" element={<DPWHProvincesPage />} />
          <Route path="/dpwh/provinces/:slug" element={<DPWHProvincePage />} />
          <Route path="/dpwh/contractors" element={<DPWHContractorsPage />} />
          <Route path="/dpwh/contractors/:slug" element={<DPWHContractorPage />} />
          <Route path="/dpwh/contractors/:slug/projects" element={<DPWHContractorProjectsPage />} />
          <Route path="/dpwh/projects/:contractId" element={<DPWHProjectPage />} />
          <Route path="/loans" element={<LoansOverview />} />
          <Route path="/loans/browse" element={<LoansBrowser key="loans" />} />
          <Route path="/loans/projects" element={<LoansBrowser key="projects" page="projects" />} />
          <Route path="/loans/projects/:slug" element={<LoanProjectPage />} />
          <Route path="/loans/regions" element={<LoanRegionsPage />} />
          <Route path="/universe" element={<Suspense fallback={<div className="h-screen bg-[#02030a]" />}><OCDSNetworkGraph /></Suspense>} />
          <Route path="/network" element={<NetworkRedirect />} />
          <Route path="/contractors" element={<ContractorsPage />} />
          <Route path="/organizations" element={<OrganizationsListPage />} />
          <Route path="/locations" element={<LocationsListPage />} />
          <Route path="/categories" element={<CategoriesListPage />} />
          <Route path="/awardees/:slug" element={<AwardeePage />} />
          <Route path="/organizations/:slug" element={<OrganizationPage />} />
          <Route path="/locations/:slug" element={<LocationPage />} />
          <Route path="/categories/:slug" element={<CategoryPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

export default App
