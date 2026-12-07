import { Route, Routes } from 'react-router-dom';
import { useEffect } from 'react';
import { GamepadNav, PadToast } from './ui/GamepadNav';
import { setUiVolume } from './ui/sfx';
import { useStore } from './store/careerStore';
import MainMenu from './screens/MainMenu';
import CreateDriver from './screens/CreateDriver';
import CareerLayout from './screens/CareerLayout';
import Offers from './screens/Offers';
import Hub from './screens/Hub';
import Weekend from './screens/Weekend';
import RaceScreen from './screens/RaceScreen';
import Standings from './screens/Standings';
import Calendar from './screens/Calendar';
import { DriverProfile, TeamProfile } from './screens/Profiles';
import { News, SeasonEnd, Legacy, Options } from './screens/Misc';
import QuickRace from './screens/QuickRace';
import DevTracks from './screens/DevTracks';
import DevRace from './screens/DevRace';
import DevCars from './screens/DevCars';

export default function App() {
  const st = useStore((s) => s.settings);
  const uiVol = st.soundOn ? st.masterVolume * st.uiVolume : 0;
  useEffect(() => setUiVolume(uiVol), [uiVol]);
  return (
    <>
    <GamepadNav />
    <PadToast />
    <Routes>
      <Route path="/" element={<MainMenu />} />
      <Route path="/novo" element={<CreateDriver />} />
      <Route path="/opcoes" element={<Options />} />
      <Route path="/corrida-rapida" element={<QuickRace />} />
      <Route path="/corrida" element={<RaceScreen />} />
      <Route element={<CareerLayout />}>
        <Route path="/propostas" element={<Offers />} />
        <Route path="/painel" element={<Hub />} />
        <Route path="/fim-de-semana" element={<Weekend />} />
        <Route path="/classificacao" element={<Standings />} />
        <Route path="/calendario" element={<Calendar />} />
        <Route path="/piloto/:id" element={<DriverProfile />} />
        <Route path="/equipe/:id" element={<TeamProfile />} />
        <Route path="/noticias" element={<News />} />
        <Route path="/temporada" element={<SeasonEnd />} />
        <Route path="/legado" element={<Legacy />} />
        <Route path="/opcoes-carreira" element={<Options inCareer />} />
      </Route>
      <Route path="/dev/tracks" element={<DevTracks />} />
      <Route path="/dev/race" element={<DevRace />} />
      <Route path="/dev/cars" element={<DevCars />} />
      <Route path="*" element={<MainMenu />} />
    </Routes>
    </>
  );
}
