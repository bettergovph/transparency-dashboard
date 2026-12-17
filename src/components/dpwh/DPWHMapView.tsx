import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, AlertCircle, Maximize2, Minimize2 } from 'lucide-react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import MarkerClusterGroup from 'react-leaflet-cluster'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { DPWHProject } from '@/types/dpwh'
import { formatCurrency, statusColors } from './dpwhData'

// Fix for default marker icons in Leaflet
import icon from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
import iconRetina from 'leaflet/dist/images/marker-icon-2x.png'

const DefaultIcon = L.icon({
  iconUrl: icon,
  iconRetinaUrl: iconRetina,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
})

L.Marker.prototype.options.icon = DefaultIcon

interface MapViewProps {
  projects: DPWHProject[]
}

function FitBounds({ projects }: MapViewProps) {
  const map = useMap()

  useEffect(() => {
    const bounds = L.latLngBounds(projects.map(p => [p.latitude!, p.longitude!]))
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 12 })
  }, [map, projects])

  return null
}

const MapView = ({ projects }: MapViewProps) => {
  const [selectedProject, setSelectedProject] = useState<DPWHProject | null>(null)
  const [displayLimit, setDisplayLimit] = useState(1000)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Filter projects with valid coordinates
  const projectsWithCoords = useMemo(() => {
    return projects.filter(p => 
      p.latitude && 
      p.longitude &&
      p.latitude >= -90 &&
      p.latitude <= 90 &&
      p.longitude >= -180 &&
      p.longitude <= 180
    )
  }, [projects])

  // Limit displayed projects strategically
  const displayedProjects = useMemo(() => {
    if (projectsWithCoords.length <= displayLimit) {
      return projectsWithCoords
    }

    // Prioritize: 1) Higher budget projects, 2) Recent years, 3) On-going status
    return [...projectsWithCoords]
      .sort((a, b) => {
        // Priority 1: Status (On-Going > Others)
        if (a.status === 'On-Going' && b.status !== 'On-Going') return -1
        if (a.status !== 'On-Going' && b.status === 'On-Going') return 1
        
        // Priority 2: Budget (higher first)
        if (a.budget !== b.budget) return b.budget - a.budget
        
        // Priority 3: Year (more recent first)
        return b.infraYear - a.infraYear
      })
      .slice(0, displayLimit)
  }, [projectsWithCoords, displayLimit])

  const getStatusColor = (status: string) => statusColors[status] ?? statusColors['Not Yet Started']

  // Create custom colored markers for different statuses
  const createCustomIcon = (status: string) => {
    const color = getStatusColor(status)
    const svgIcon = `
      <svg width="25" height="41" viewBox="0 0 25 41" xmlns="http://www.w3.org/2000/svg">
        <path d="M12.5 0C5.6 0 0 5.6 0 12.5c0 9.4 12.5 28.5 12.5 28.5S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" 
              fill="${color}" stroke="#fff" stroke-width="2"/>
        <circle cx="12.5" cy="12.5" r="5" fill="#fff"/>
      </svg>
    `
    return L.divIcon({
      html: svgIcon,
      className: 'custom-marker',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34]
    })
  }

  const handleIncreaseLimit = () => {
    setDisplayLimit(prev => Math.min(prev + 1000, projectsWithCoords.length))
  }

  const toggleFullscreen = () => setIsFullscreen(open => !open)

  useEffect(() => {
    if (!isFullscreen) return
    const exit = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFullscreen(false)
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [isFullscreen])

  if (projectsWithCoords.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4">
        <MapPin className="h-16 w-16 text-gray-300 mb-4" />
        <h3 className="text-xl font-semibold text-gray-900 mb-2">No Location Data</h3>
        <p className="text-gray-600 text-center max-w-md">
          None of the filtered projects have valid coordinate information to display on the map.
        </p>
      </div>
    )
  }

  return (
    <div className={isFullscreen ? 'fixed inset-0 z-[1200] flex flex-col bg-white' : 'relative'}>
      {/* Info Banner */}
      <div className="bg-blue-50 border-b border-blue-200 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Left: Project Info */}
          <div className="flex min-w-0 flex-1 items-start gap-2 max-sm:basis-full">
            <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm min-w-0">
              <p className="font-medium text-blue-900">
                Showing {displayedProjects.length.toLocaleString()} of {projectsWithCoords.length.toLocaleString()} projects with location data
              </p>
              <p className="text-blue-700 text-xs mt-1">
                {projectsWithCoords.length > displayLimit && (
                  <>Projects are prioritized by status, budget, and year. </>
                )}
                {projects.length - projectsWithCoords.length > 0 && (
                  <>{(projects.length - projectsWithCoords.length).toLocaleString()} projects without coordinates are hidden. </>
                )}
              </p>
            </div>
          </div>
          
          {/* Center: Fullscreen Toggle Button */}
          <button
            onClick={toggleFullscreen}
            className="btn btn-primary px-2 py-2 sm:px-4"
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-4 w-4" />
                <span className="text-sm">Exit Fullscreen</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" />
                <span className="text-sm">Fullscreen Map</span>
              </>
            )}
          </button>

          {/* Right: Show More Button */}
          <div className="flex justify-end">
            {displayedProjects.length < projectsWithCoords.length && (
              <button
                onClick={handleIncreaseLimit}
                className="btn btn-outline px-2 py-2 sm:px-4"
              >
                Show {Math.min(1000, projectsWithCoords.length - displayedProjects.length)} More
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Map Container */}
      <div className={`relative bg-ed-paper-2 ${isFullscreen ? 'min-h-0 flex-1' : 'h-[min(600px,75dvh)]'}`}>
        <MapContainer
          key={isFullscreen ? 'expanded' : 'inline'}
          center={[12.8797, 121.7740]}
          zoom={7}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
          className="z-0"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds projects={displayedProjects} />
          
          {/* Render markers with clustering */}
          <MarkerClusterGroup
            chunkedLoading
            maxClusterRadius={2}
          >
            {displayedProjects.map((project) => (
              <Marker
                key={project.contractId}
                position={[project.latitude!, project.longitude!]}
                icon={createCustomIcon(project.status)}
                opacity={selectedProject && selectedProject.contractId !== project.contractId ? 0.4 : 1}
                zIndexOffset={selectedProject?.contractId === project.contractId ? 1000 : 0}
              >
                <Popup maxWidth={300}>
                  <div className="p-2">
                    <Link
                      to={`/dpwh/projects/${project.contractId}`}
                      className="font-semibold text-blue-600 hover:underline block mb-2"
                    >
                      {project.contractId}
                    </Link>
                    <p className="text-xs text-gray-900 mb-2 line-clamp-3">
                      {project.description}
                    </p>
                    <div className="space-y-1 text-xs mb-3">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Budget:</span>
                        <span className="font-semibold">{formatCurrency(project.budget)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Progress:</span>
                        <span className="font-semibold">{project.progress.toFixed(1)}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600">Status:</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          project.status === 'Completed' ? 'bg-green-100 text-green-800' :
                          project.status === 'On-Going' ? 'bg-blue-100 text-blue-800' :
                          project.status === 'For Procurement' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {project.status}
                        </span>
                      </div>
                      <div className="pt-1 border-t">
                        <span className="text-gray-600">Location:</span>
                        <p className="text-gray-900">{project.location.province}, {project.location.region}</p>
                      </div>
                    </div>
                    <Link
                      to={`/dpwh/projects/${project.contractId}`}
                      className="block w-full bg-blue-600 hover:bg-blue-700 text-white text-center font-medium py-2 px-4 rounded transition-colors"
                    >
                      View Details
                    </Link>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MarkerClusterGroup>
        </MapContainer>

        {/* Legend */}
        <details
          open={window.matchMedia('(min-width: 640px)').matches}
          className="absolute top-3 right-3 z-10 border border-ed-rule-strong bg-white p-3"
        >
          <summary className="text-sm font-semibold">Project status</summary>
          <div className="mt-3 space-y-2">
            {Object.entries(statusColors).map(([status, color]) => {
              const count = displayedProjects.filter(p => p.status === status || (status === 'Not Yet Started' && p.status === 'Not Started')).length
              return (
                <div key={status} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div 
                      className="w-3 h-3 rounded-full" 
                      style={{ backgroundColor: color }}
                    />
                    <span className="text-xs text-gray-700">{status}</span>
                  </div>
                  <span className="text-xs font-semibold text-gray-900">{count}</span>
                </div>
              )
            })}
          </div>
        </details>
      </div>

      {/* Project List - Scrollable sidebar - Only show when not in fullscreen */}
      {!isFullscreen && (
        <div className="border-t border-gray-200 bg-white">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
            <h3 className="font-semibold text-sm text-gray-900">Projects on Map</h3>
            <p className="text-xs text-gray-600 mt-0.5">Select a project to highlight it on the map</p>
          </div>
          <div className="overflow-y-auto max-h-96">
            <div className="divide-y divide-gray-100">
            {displayedProjects.map((project) => (
              <div
                key={project.contractId}
                className={`p-3 hover:bg-gray-50 transition-colors cursor-pointer ${
                  selectedProject?.contractId === project.contractId ? 'bg-blue-50' : ''
                }`}
                onClick={() => setSelectedProject(project)}
                tabIndex={0}
                onKeyDown={event => {
                  if (event.key === 'Enter' && event.target === event.currentTarget) setSelectedProject(project)
                }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-2 h-2 rounded-full flex-shrink-0 mt-2"
                    style={{ backgroundColor: getStatusColor(project.status) }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <Link
                        to={`/dpwh/projects/${project.contractId}`}
                        className="font-medium text-sm text-blue-600 hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {project.contractId}
                      </Link>
                      <span className="text-xs font-semibold text-gray-900 whitespace-nowrap">
                        {formatCurrency(project.budget)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-900 line-clamp-2 mb-1">
                      {project.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {project.location.province}
                      </span>
                      <span>
                        {project.latitude!.toFixed(4)}, {project.longitude!.toFixed(4)}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                        project.status === 'Completed' ? 'bg-green-100 text-green-800' :
                        project.status === 'On-Going' ? 'bg-blue-100 text-blue-800' :
                        project.status === 'For Procurement' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {project.status}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        </div>
      )}    
    </div>
  )
}

export default MapView
