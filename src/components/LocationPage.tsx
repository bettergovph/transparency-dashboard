import { useParams } from 'react-router-dom'
import EnhancedSearchInterface from './EnhancedSearchInterface'

export default function LocationPage() {
  const { slug } = useParams()
  return <EnhancedSearchInterface key={slug} filterType="location" filterValue={slug} enableDeduplication={false} limit={10000} />
}
