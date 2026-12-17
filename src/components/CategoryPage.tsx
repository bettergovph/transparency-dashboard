import { useParams } from 'react-router-dom'
import EnhancedSearchInterface from './EnhancedSearchInterface'

export default function CategoryPage() {
  const { slug } = useParams()
  return <EnhancedSearchInterface key={slug} filterType="category" filterValue={slug} enableDeduplication={false} limit={10000} />
}
