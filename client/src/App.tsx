import { Link, Route, Routes } from 'react-router';
import PrintPage from './pages/PrintPage';
import TripPage from './pages/TripPage';
import TripsPage from './pages/TripsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<TripsPage />} />
      <Route path="/trips/:id" element={<TripPage />} />
      <Route path="/trips/:id/print" element={<PrintPage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export function NotFound({ message = 'Página não encontrada' }: { message?: string }) {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div>
        <div className="text-5xl">🧭</div>
        <h1 className="mt-3 text-xl font-semibold">{message}</h1>
        <Link to="/" className="mt-4 inline-block font-medium text-indigo-600 hover:underline">
          Voltar para minhas viagens
        </Link>
      </div>
    </div>
  );
}
