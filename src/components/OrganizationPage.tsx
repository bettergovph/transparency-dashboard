import { useParams } from 'react-router-dom'
import EnhancedSearchInterface from './EnhancedSearchInterface'

export default function OrganizationPage() {
  const { slug } = useParams()
  return <EnhancedSearchInterface key={slug} filterType="organization" filterValue={slug} enableDeduplication={false} limit={10000} />
}
