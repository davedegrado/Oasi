import { Redirect } from 'expo-router'
import { useSession } from '../data/session'
import { Loading } from '../ui/kit'

/** Ingresso: alla schermata di accesso, oppure all'area del proprio ruolo */
export default function Index() {
  const { ready, backend } = useSession()
  if (!ready) return <Loading />
  if (!backend) return <Redirect href="/accesso" />
  return <Redirect href={backend.session.role === 'admin' ? '/admin' : backend.session.role === 'insegnante' ? '/insegnante' : '/atleta'} />
}
