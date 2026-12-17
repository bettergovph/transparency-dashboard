import { useParams } from 'react-router-dom'
import EnhancedSearchInterface from './EnhancedSearchInterface'

export default function AwardeePage() {
  const { slug } = useParams()
  return <EnhancedSearchInterface key={slug} filterType="awardee" filterValue={slug} enableDeduplication={false} limit={5000} />
}
