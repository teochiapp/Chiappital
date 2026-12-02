import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import {
  Guitar, Plus, Search, Music2, CheckCircle2, Clock, Sparkles,
  Edit2, Trash2, ExternalLink, X, FolderPlus, ArrowLeft, SlidersHorizontal
} from 'lucide-react';
import personalApiService from '../services/personalApiService';

const LOCAL_STORAGE_KEY = 'chiappital_repertoire_local_v1';

const DEFAULT_LOCAL_DATA = {
  categories: [
    { id: 1, name: 'Español', color: '#f59e0b', sort_order: 1 },
    { id: 2, name: 'Inglés', color: '#38bdf8', sort_order: 2 },
    { id: 3, name: 'Fingerstyle', color: '#a78bfa', sort_order: 3 },
  ],
  songs: []
};

const CATEGORY_COLORS = [
  { label: 'Ámbar', value: '#f59e0b' },
  { label: 'Celeste', value: '#38bdf8' },
  { label: 'Violeta', value: '#a78bfa' },
  { label: 'Esmeralda', value: '#34d399' },
  { label: 'Coral', value: '#fb7185' },
  { label: 'Dorado', value: '#facc15' },
];

const STATUS_META = {
  ready: {
    label: 'Lista',
    fullLabel: 'Lista para tocar',
    color: '#34d399',
    bg: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(52, 211, 153, 0.3)',
    next: 'practicing'
  },
  practicing: {
    label: 'En práctica',
    fullLabel: 'En práctica',
    color: '#fbbf24',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(251, 191, 36, 0.3)',
    next: 'wishlist'
  },
  wishlist: {
    label: 'Por sacar',
    fullLabel: 'Por sacar',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.12)',
    border: 'rgba(148, 163, 184, 0.25)',
    next: 'ready'
  }
};

const TUNING_PRESETS = ['Estándar', 'Medio tono abajo (Eb)', 'Drop D', 'DADGAD', 'Open G', 'Open D'];
const CAPO_PRESETS = ['', 'Capo 1', 'Capo 2', 'Capo 3', 'Capo 4', 'Capo 5', 'Capo 6', 'Capo 7'];

function loadLocalRepertoire() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.categories) && Array.isArray(parsed.songs)) return parsed;
    }
  } catch { /* ignorar */ }
  return DEFAULT_LOCAL_DATA;
}

function saveLocalRepertoire(categories, songs) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify({ categories, songs }));
  } catch { /* ignorar */ }
}

const RepertoirePage = () => {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'ready' | 'practicing' | 'wishlist'

  // Modal de canción
  const [songModalOpen, setSongModalOpen] = useState(false);
  const [editingSong, setEditingSong] = useState(null);
  const [songForm, setSongForm] = useState({
    title: '', artist: '', category_id: '', tuning: 'Estándar', capo: '', status: 'ready', tab_url: '', notes: ''
  });
  const [savingSong, setSavingSong] = useState(false);

  // Modal de categoría
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', color: '#f59e0b' });
  const [savingCat, setSavingCat] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const data = await personalApiService.getRepertoire();
        if (!active) return;
        setCategories(data.categories || []);
        setSongs(data.songs || []);
        setOfflineMode(false);
        saveLocalRepertoire(data.categories || [], data.songs || []);
      } catch {
        if (!active) return;
        const local = loadLocalRepertoire();
        setCategories(local.categories);
        setSongs(local.songs);
        setOfflineMode(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  const stats = useMemo(() => ({
    total: songs.length,
    ready: songs.filter(s => s.status === 'ready').length,
    practicing: songs.filter(s => s.status === 'practicing').length,
    categories: categories.length
  }), [songs, categories]);

  const filteredSongsByCategory = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map();
    categories.forEach(c => map.set(c.id, []));

    for (const s of songs) {
      if (statusFilter !== 'all' && s.status !== statusFilter) continue;
      if (q) {
        const hay = `${s.title || ''} ${s.artist || ''} ${s.notes || ''} ${s.tuning || ''} ${s.capo || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const list = map.get(Number(s.category_id)) || map.get(s.category_id);
      if (list) list.push(s);
    }
    return map;
  }, [categories, songs, search, statusFilter]);

  const openNewSongModal = (defaultCategoryId = '') => {
    setErrorMsg('');
    setEditingSong(null);
    setSongForm({
      title: '',
      artist: '',
      category_id: defaultCategoryId || categories[0]?.id || '',
      tuning: 'Estándar',
      capo: '',
      status: 'ready',
      tab_url: '',
      notes: ''
    });
    setSongModalOpen(true);
  };

  const openEditSongModal = (song) => {
    setErrorMsg('');
    setEditingSong(song);
    setSongForm({
      title: song.title || '',
      artist: song.artist || '',
      category_id: song.category_id,
      tuning: song.tuning || 'Estándar',
      capo: song.capo || '',
      status: song.status || 'ready',
      tab_url: song.tab_url || '',
      notes: song.notes || ''
    });
    setSongModalOpen(true);
  };

  const handleSaveSong = async (e) => {
    e.preventDefault();
    if (!songForm.title.trim() || !songForm.category_id) return;
    setSavingSong(true);
    setErrorMsg('');
    const payload = {
      ...songForm,
      category_id: Number(songForm.category_id),
      title: songForm.title.trim(),
      artist: songForm.artist.trim() || null,
      tuning: songForm.tuning.trim() || 'Estándar',
      capo: songForm.capo.trim() || null,
      tab_url: songForm.tab_url.trim() || null,
      notes: songForm.notes.trim() || null
    };

    try {
      if (offlineMode) {
        let nextSongs;
        if (editingSong) {
          nextSongs = songs.map(s => s.id === editingSong.id ? { ...s, ...payload } : s);
        } else {
          nextSongs = [{ id: Date.now(), ...payload }, ...songs];
        }
        setSongs(nextSongs);
        saveLocalRepertoire(categories, nextSongs);
      } else if (editingSong) {
        const res = await personalApiService.updateRepertoireSong(editingSong.id, payload);
        const nextSongs = songs.map(s => s.id === editingSong.id ? res.song : s);
        setSongs(nextSongs);
        saveLocalRepertoire(categories, nextSongs);
      } else {
        const res = await personalApiService.createRepertoireSong(payload);
        const nextSongs = [res.song, ...songs];
        setSongs(nextSongs);
        saveLocalRepertoire(categories, nextSongs);
      }
      setSongModalOpen(false);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo guardar la canción.');
    } finally {
      setSavingSong(false);
    }
  };

  const handleCycleStatus = async (song) => {
    const nextStatus = STATUS_META[song.status]?.next || 'ready';
    const optimistic = songs.map(s => s.id === song.id ? { ...s, status: nextStatus } : s);
    setSongs(optimistic);
    saveLocalRepertoire(categories, optimistic);
    if (offlineMode) return;
    try {
      await personalApiService.updateRepertoireSong(song.id, { status: nextStatus });
    } catch {
      setSongs(songs);
    }
  };

  const handleDeleteSong = async (song) => {
    if (!window.confirm(`¿Eliminar "${song.title}" del repertorio?`)) return;
    const nextSongs = songs.filter(s => s.id !== song.id);
    setSongs(nextSongs);
    saveLocalRepertoire(categories, nextSongs);
    if (offlineMode) return;
    try {
      await personalApiService.deleteRepertoireSong(song.id);
    } catch {
      setSongs(songs);
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setSavingCat(true);
    setErrorMsg('');
    try {
      if (offlineMode) {
        const created = { id: Date.now(), name: catForm.name.trim(), color: catForm.color, sort_order: categories.length + 1 };
        const nextCats = [...categories, created];
        setCategories(nextCats);
        saveLocalRepertoire(nextCats, songs);
      } else {
        const res = await personalApiService.createRepertoireCategory({
          name: catForm.name.trim(),
          color: catForm.color
        });
        const nextCats = [...categories, res.category];
        setCategories(nextCats);
        saveLocalRepertoire(nextCats, songs);
      }
      setCatForm({ name: '', color: '#f59e0b' });
      setCatModalOpen(false);
    } catch (err) {
      setErrorMsg(err.message || 'No se pudo crear la categoría.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat) => {
    const count = songs.filter(s => Number(s.category_id) === Number(cat.id)).length;
    const msg = count > 0
      ? `¿Eliminar la categoría "${cat.name}" y sus ${count} canción(es)?`
      : `¿Eliminar la categoría "${cat.name}"?`;
    if (!window.confirm(msg)) return;

    const nextCats = categories.filter(c => c.id !== cat.id);
    const nextSongs = songs.filter(s => Number(s.category_id) !== Number(cat.id));
    setCategories(nextCats);
    setSongs(nextSongs);
    saveLocalRepertoire(nextCats, nextSongs);
    if (offlineMode) return;
    try {
      await personalApiService.deleteRepertoireCategory(cat.id);
    } catch {
      setCategories(categories);
      setSongs(songs);
    }
  };

  return (
    <Container>
      <TopBackRow>
        <BackBtn onClick={() => navigate('/personal')}>
          <ArrowLeft size={15} />
          Volver al Dashboard Personal
        </BackBtn>
        {offlineMode && (
          <OfflineBadge>Modo local (se sincronizará al desplegar la API)</OfflineBadge>
        )}
      </TopBackRow>

      {/* Hero Acústico / Escenario */}
      <HeroCard>
        <HeroGlow />
        <HeroLeft>
          <HeroBadge>
            <Guitar size={14} />
            REPERTORIO DE GUITARRA
          </HeroBadge>
          <HeroTitle>Tu Setlist Personal</HeroTitle>
          <HeroSubtitle>
            Organizá tus canciones por estilo, afinación y capo para tener siempre tu repertorio listo para tocar.
          </HeroSubtitle>
        </HeroLeft>

        <HeroStats>
          <StatPill>
            <Music2 size={18} color="#f59e0b" />
            <div>
              <strong>{stats.total}</strong>
              <span>Canciones</span>
            </div>
          </StatPill>
          <StatPill>
            <CheckCircle2 size={18} color="#34d399" />
            <div>
              <strong>{stats.ready}</strong>
              <span>Listas</span>
            </div>
          </StatPill>
          <StatPill>
            <Clock size={18} color="#fbbf24" />
            <div>
              <strong>{stats.practicing}</strong>
              <span>En práctica</span>
            </div>
          </StatPill>
          <StatPill>
            <Sparkles size={18} color="#a78bfa" />
            <div>
              <strong>{stats.categories}</strong>
              <span>Categorías</span>
            </div>
          </StatPill>
        </HeroStats>
      </HeroCard>

      {/* Barra de controles */}
      <Toolbar>
        <SearchBox>
          <Search size={16} color="#64748b" />
          <input
            type="text"
            placeholder="Buscar canción, artista, capo o notas..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <ClearSearchBtn onClick={() => setSearch('')} aria-label="Limpiar búsqueda">
              <X size={14} />
            </ClearSearchBtn>
          )}
        </SearchBox>

        <FilterPills>
          {[
            { id: 'all', label: 'Todas' },
            { id: 'ready', label: 'Listas' },
            { id: 'practicing', label: 'En práctica' },
            { id: 'wishlist', label: 'Por sacar' }
          ].map(f => (
            <FilterPill
              key={f.id}
              $active={statusFilter === f.id}
              onClick={() => setStatusFilter(f.id)}
            >
              {f.label}
            </FilterPill>
          ))}
        </FilterPills>

        <ToolbarActions>
          <SecondaryBtn onClick={() => { setErrorMsg(''); setCatModalOpen(true); }}>
            <FolderPlus size={16} />
            Nueva Categoría
          </SecondaryBtn>
          <PrimaryBtn onClick={() => openNewSongModal()} disabled={categories.length === 0}>
            <Plus size={16} />
            Agregar Canción
          </PrimaryBtn>
        </ToolbarActions>
      </Toolbar>

      {/* Cuadros por Categoría */}
      {loading ? (
        <LoadingBox>Afinando repertorio…</LoadingBox>
      ) : categories.length === 0 ? (
        <EmptyBoard>
          <Guitar size={38} color="#f59e0b" />
          <p>Creá tu primera categoría para empezar a armar tu repertorio.</p>
          <PrimaryBtn onClick={() => setCatModalOpen(true)}>
            <FolderPlus size={16} />
            Crear categoría
          </PrimaryBtn>
        </EmptyBoard>
      ) : (
        <CategoryGrid>
          {categories.map(cat => {
            const catSongs = filteredSongsByCategory.get(cat.id) || [];
            const totalInCat = songs.filter(s => Number(s.category_id) === Number(cat.id)).length;
            const readyInCat = songs.filter(s => Number(s.category_id) === Number(cat.id) && s.status === 'ready').length;
            const accent = cat.color || '#f59e0b';

            return (
              <CategoryCard key={cat.id} $accent={accent}>
                <CategoryHeader>
                  <CategoryTitleWrap>
                    <CategoryDot $color={accent} />
                    <div>
                      <CategoryTitle>{cat.name}</CategoryTitle>
                      <CategoryMeta>
                        {totalInCat} {totalInCat === 1 ? 'tema' : 'temas'} · {readyInCat} {readyInCat === 1 ? 'listo' : 'listas'}
                      </CategoryMeta>
                    </div>
                  </CategoryTitleWrap>
                  <CategoryHeaderBtns>
                    <IconActionBtn
                      $accent={accent}
                      onClick={() => openNewSongModal(cat.id)}
                      title={`Agregar canción en ${cat.name}`}
                    >
                      <Plus size={15} />
                    </IconActionBtn>
                    <IconActionBtn
                      $danger
                      onClick={() => handleDeleteCategory(cat)}
                      title={`Eliminar categoría ${cat.name}`}
                    >
                      <Trash2 size={14} />
                    </IconActionBtn>
                  </CategoryHeaderBtns>
                </CategoryHeader>

                <SongList>
                  {catSongs.length === 0 ? (
                    <EmptyCategoryBox>
                      <Music2 size={20} color="#475569" />
                      <span>
                        {search || statusFilter !== 'all'
                          ? 'Sin coincidencias con el filtro actual'
                          : 'Todavía no hay canciones en este cuadro'}
                      </span>
                      {!search && statusFilter === 'all' && (
                        <InlineAddBtn $accent={accent} onClick={() => openNewSongModal(cat.id)}>
                          + Agregar primera canción
                        </InlineAddBtn>
                      )}
                    </EmptyCategoryBox>
                  ) : (
                    catSongs.map(song => {
                      const st = STATUS_META[song.status] || STATUS_META.ready;
                      return (
                        <SongItem key={song.id}>
                          <SongTop>
                            <StatusBtn
                              onClick={() => handleCycleStatus(song)}
                              $color={st.color}
                              $bg={st.bg}
                              $border={st.border}
                              title="Click para cambiar estado (Lista → En práctica → Por sacar)"
                            >
                              {st.label}
                            </StatusBtn>
                            <SongActions>
                              {song.tab_url && (
                                <TabAnchor
                                  href={song.tab_url.startsWith('http') ? song.tab_url : `https://${song.tab_url}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Abrir tablatura / video"
                                >
                                  <ExternalLink size={13} />
                                </TabAnchor>
                              )}
                              <MiniBtn onClick={() => openEditSongModal(song)} title="Editar canción">
                                <Edit2 size={13} />
                              </MiniBtn>
                              <MiniBtn $danger onClick={() => handleDeleteSong(song)} title="Eliminar canción">
                                <Trash2 size={13} />
                              </MiniBtn>
                            </SongActions>
                          </SongTop>

                          <SongTitle>{song.title}</SongTitle>
                          {song.artist && <SongArtist>{song.artist}</SongArtist>}

                          {(song.capo || (song.tuning && song.tuning !== 'Estándar')) && (
                            <TagsRow>
                              {song.capo && <MetaTag $warm>{song.capo}</MetaTag>}
                              {song.tuning && song.tuning !== 'Estándar' && (
                                <MetaTag>
                                  <SlidersHorizontal size={10} />
                                  {song.tuning}
                                </MetaTag>
                              )}
                            </TagsRow>
                          )}

                          {song.notes && <SongNotes>{song.notes}</SongNotes>}
                        </SongItem>
                      );
                    })
                  )}
                </SongList>
              </CategoryCard>
            );
          })}
        </CategoryGrid>
      )}

      {/* Modal Agregar / Editar Canción */}
      {songModalOpen && (
        <ModalOverlay onClick={() => setSongModalOpen(false)}>
          <ModalBox onClick={e => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>
                <Guitar size={18} color="#f59e0b" />
                {editingSong ? 'Editar Canción' : 'Nueva Canción'}
              </ModalTitle>
              <CloseBtn onClick={() => setSongModalOpen(false)}><X size={18} /></CloseBtn>
            </ModalHeader>

            <Form onSubmit={handleSaveSong}>
              {errorMsg && <ErrorNotice>{errorMsg}</ErrorNotice>}

              <FormGrid>
                <Field>
                  <Label>Título *</Label>
                  <Input
                    type="text"
                    placeholder="ej: Blackbird, De Música Ligera..."
                    value={songForm.title}
                    onChange={e => setSongForm(p => ({ ...p, title: e.target.value }))}
                    required
                    autoFocus
                  />
                </Field>
                <Field>
                  <Label>Artista / Banda</Label>
                  <Input
                    type="text"
                    placeholder="ej: The Beatles, Soda Stereo..."
                    value={songForm.artist}
                    onChange={e => setSongForm(p => ({ ...p, artist: e.target.value }))}
                  />
                </Field>
              </FormGrid>

              <FormGrid>
                <Field>
                  <Label>Categoría *</Label>
                  <Select
                    value={songForm.category_id}
                    onChange={e => setSongForm(p => ({ ...p, category_id: e.target.value }))}
                    required
                  >
                    {categories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field>
                  <Label>Estado</Label>
                  <Select
                    value={songForm.status}
                    onChange={e => setSongForm(p => ({ ...p, status: e.target.value }))}
                  >
                    <option value="ready">Lista para tocar</option>
                    <option value="practicing">En práctica</option>
                    <option value="wishlist">Por sacar</option>
                  </Select>
                </Field>
              </FormGrid>

              <FormGrid>
                <Field>
                  <Label>Afinación</Label>
                  <Select
                    value={songForm.tuning}
                    onChange={e => setSongForm(p => ({ ...p, tuning: e.target.value }))}
                  >
                    {TUNING_PRESETS.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </Select>
                </Field>
                <Field>
                  <Label>Capo</Label>
                  <Select
                    value={songForm.capo}
                    onChange={e => setSongForm(p => ({ ...p, capo: e.target.value }))}
                  >
                    <option value="">Sin capo</option>
                    {CAPO_PRESETS.filter(Boolean).map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </Select>
                </Field>
              </FormGrid>

              <Field>
                <Label>Link a Tablatura / YouTube (Opcional)</Label>
                <Input
                  type="text"
                  placeholder="https://tabs.ultimate-guitar.com/..."
                  value={songForm.tab_url}
                  onChange={e => setSongForm(p => ({ ...p, tab_url: e.target.value }))}
                />
              </Field>

              <Field>
                <Label>Notas / Acordes / Recordatorios</Label>
                <Textarea
                  rows={3}
                  placeholder="ej: Intro arpegiada en Em - C - G - D · Rasgueo suave en estribillo"
                  value={songForm.notes}
                  onChange={e => setSongForm(p => ({ ...p, notes: e.target.value }))}
                />
              </Field>

              <ModalFooter>
                <SecondaryBtn type="button" onClick={() => setSongModalOpen(false)}>Cancelar</SecondaryBtn>
                <PrimaryBtn type="submit" disabled={savingSong}>
                  {savingSong ? 'Guardando…' : editingSong ? 'Guardar Cambios' : 'Agregar al Repertorio'}
                </PrimaryBtn>
              </ModalFooter>
            </Form>
          </ModalBox>
        </ModalOverlay>
      )}

      {/* Modal Nueva Categoría */}
      {catModalOpen && (
        <ModalOverlay onClick={() => setCatModalOpen(false)}>
          <ModalBox style={{ maxWidth: '420px' }} onClick={e => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>
                <FolderPlus size={18} color="#f59e0b" />
                Nueva Categoría
              </ModalTitle>
              <CloseBtn onClick={() => setCatModalOpen(false)}><X size={18} /></CloseBtn>
            </ModalHeader>

            <Form onSubmit={handleSaveCategory}>
              {errorMsg && <ErrorNotice>{errorMsg}</ErrorNotice>}
              <Field>
                <Label>Nombre de la categoría *</Label>
                <Input
                  type="text"
                  placeholder="ej: Rock Nacional, Acústico, Fogón, Blues..."
                  value={catForm.name}
                  onChange={e => setCatForm(p => ({ ...p, name: e.target.value }))}
                  required
                  autoFocus
                />
              </Field>

              <Field>
                <Label>Color del cuadro</Label>
                <ColorPickerRow>
                  {CATEGORY_COLORS.map(c => (
                    <ColorSwatch
                      key={c.value}
                      type="button"
                      $color={c.value}
                      $active={catForm.color === c.value}
                      onClick={() => setCatForm(p => ({ ...p, color: c.value }))}
                      title={c.label}
                    />
                  ))}
                </ColorPickerRow>
              </Field>

              <ModalFooter>
                <SecondaryBtn type="button" onClick={() => setCatModalOpen(false)}>Cancelar</SecondaryBtn>
                <PrimaryBtn type="submit" disabled={savingCat}>
                  {savingCat ? 'Creando…' : 'Crear Categoría'}
                </PrimaryBtn>
              </ModalFooter>
            </Form>
          </ModalBox>
        </ModalOverlay>
      )}
    </Container>
  );
};

// ─── Estilos ─────────────────────────────────────────────────────────────────

const fadeUp = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Container = styled.div`
  max-width: 1440px;
  margin: 0 auto;
  padding: 1.5rem 2rem 3rem;
  color: #e2e8f0;
  animation: ${fadeUp} 0.3s ease-out;

  @media (max-width: 768px) {
    padding: 1rem 1rem 2.5rem;
  }
`;

const TopBackRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 1rem;
`;

const BackBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  background: transparent;
  border: none;
  color: #94a3b8;
  font-size: 0.85rem;
  font-weight: 500;
  cursor: pointer;
  padding: 0.3rem 0;
  transition: color 0.15s;

  &:hover {
    color: #f8fafc;
  }
`;

const OfflineBadge = styled.span`
  font-size: 0.74rem;
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.28);
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
`;

const HeroCard = styled.section`
  position: relative;
  overflow: hidden;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 1.5rem;
  padding: 1.75rem 2rem;
  border-radius: 20px;
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(139, 92, 246, 0.1) 100%);
  border: 1px solid rgba(245, 158, 11, 0.24);
  box-shadow: 0 20px 50px rgba(2, 6, 23, 0.45);
  margin-bottom: 1.5rem;

  @media (max-width: 768px) {
    padding: 1.35rem;
  }
`;

const HeroGlow = styled.div`
  position: absolute;
  top: -80px;
  right: -60px;
  width: 260px;
  height: 260px;
  background: radial-gradient(circle, rgba(245, 158, 11, 0.18) 0%, transparent 70%);
  pointer-events: none;
`;

const HeroLeft = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  z-index: 1;
`;

const HeroBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  width: fit-content;
  font-family: monospace;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  color: #fbbf24;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(245, 158, 11, 0.3);
  padding: 0.25rem 0.65rem;
  border-radius: 999px;
`;

const HeroTitle = styled.h1`
  margin: 0.15rem 0 0;
  font-family: 'Unbounded', sans-serif;
  font-size: 1.75rem;
  color: #ffffff;

  @media (max-width: 640px) {
    font-size: 1.35rem;
  }
`;

const HeroSubtitle = styled.p`
  margin: 0;
  color: #94a3b8;
  font-size: 0.92rem;
  max-width: 560px;
`;

const HeroStats = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  z-index: 1;
`;

const StatPill = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  background: rgba(2, 6, 23, 0.52);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 12px;
  padding: 0.65rem 0.95rem;
  min-width: 112px;

  div {
    display: flex;
    flex-direction: column;
  }

  strong {
    font-family: 'Unbounded', monospace;
    font-size: 1.1rem;
    color: #f8fafc;
    line-height: 1.1;
  }

  span {
    font-size: 0.72rem;
    color: #94a3b8;
  }
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-bottom: 1.5rem;
`;

const SearchBox = styled.div`
  flex: 1;
  min-width: 240px;
  max-width: 380px;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  background: rgba(15, 23, 42, 0.85);
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 10px;
  padding: 0.55rem 0.85rem;

  input {
    flex: 1;
    background: transparent;
    border: none;
    color: #f8fafc;
    font-size: 0.88rem;
    outline: none;
    &::placeholder { color: #64748b; }
  }
`;

const ClearSearchBtn = styled.button`
  background: transparent;
  border: none;
  color: #64748b;
  cursor: pointer;
  display: flex;
  padding: 0.15rem;
  &:hover { color: #f8fafc; }
`;

const FilterPills = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.14);
  padding: 0.25rem;
  border-radius: 10px;
`;

const FilterPill = styled.button`
  border: none;
  background: ${p => p.$active ? 'rgba(245, 158, 11, 0.22)' : 'transparent'};
  color: ${p => p.$active ? '#fbbf24' : '#94a3b8'};
  font-size: 0.8rem;
  font-weight: 600;
  padding: 0.4rem 0.78rem;
  border-radius: 7px;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    color: #f8fafc;
  }
`;

const ToolbarActions = styled.div`
  display: flex;
  gap: 0.6rem;
  flex-wrap: wrap;
`;

const PrimaryBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  color: #ffffff;
  border: none;
  padding: 0.62rem 1.05rem;
  border-radius: 10px;
  font-size: 0.86rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 8px 20px rgba(245, 158, 11, 0.3);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const SecondaryBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  background: rgba(148, 163, 184, 0.08);
  color: #e2e8f0;
  border: 1px solid rgba(148, 163, 184, 0.2);
  padding: 0.62rem 1rem;
  border-radius: 10px;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(148, 163, 184, 0.16);
    color: #ffffff;
  }
`;

const LoadingBox = styled.div`
  text-align: center;
  padding: 3rem;
  color: #94a3b8;
`;

const EmptyBoard = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
  padding: 3.5rem 1.5rem;
  background: rgba(15, 23, 42, 0.6);
  border: 1px dashed rgba(245, 158, 11, 0.28);
  border-radius: 16px;
  color: #94a3b8;
`;

const CategoryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1.25rem;
  align-items: start;

  @media (max-width: 1150px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`;

const CategoryCard = styled.div`
  background: linear-gradient(180deg, rgba(17, 25, 44, 0.94) 0%, rgba(11, 17, 32, 0.96) 100%);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-top: 3px solid ${p => p.$accent};
  border-radius: 16px;
  padding: 1.1rem 1.15rem 1.2rem;
  box-shadow: 0 14px 34px rgba(2, 6, 23, 0.4);
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
`;

const CategoryHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding-bottom: 0.7rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.1);
`;

const CategoryTitleWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
`;

const CategoryDot = styled.span`
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: ${p => p.$color};
  box-shadow: 0 0 12px ${p => p.$color};
  flex-shrink: 0;
`;

const CategoryTitle = styled.h2`
  margin: 0;
  font-family: 'Unbounded', sans-serif;
  font-size: 1rem;
  color: #f8fafc;
`;

const CategoryMeta = styled.div`
  font-size: 0.75rem;
  color: #64748b;
  margin-top: 0.1rem;
`;

const CategoryHeaderBtns = styled.div`
  display: flex;
  align-items: center;
  gap: 0.35rem;
`;

const IconActionBtn = styled.button`
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid ${p => p.$danger ? 'rgba(248, 113, 113, 0.22)' : 'rgba(148, 163, 184, 0.18)'};
  background: rgba(2, 6, 23, 0.45);
  color: ${p => p.$danger ? '#f87171' : (p.$accent || '#e2e8f0')};
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    background: ${p => p.$danger ? 'rgba(239, 68, 68, 0.18)' : 'rgba(148, 163, 184, 0.16)'};
  }
`;

const SongList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
`;

const EmptyCategoryBox = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.45rem;
  padding: 1.65rem 1rem;
  border-radius: 12px;
  background: rgba(2, 6, 23, 0.35);
  border: 1px dashed rgba(148, 163, 184, 0.14);
  color: #64748b;
  font-size: 0.8rem;
`;

const InlineAddBtn = styled.button`
  margin-top: 0.2rem;
  background: transparent;
  border: 1px solid ${p => p.$accent};
  color: ${p => p.$accent};
  font-size: 0.76rem;
  font-weight: 600;
  padding: 0.35rem 0.7rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    background: rgba(255, 255, 255, 0.06);
  }
`;

const SongItem = styled.div`
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.12);
  border-radius: 12px;
  padding: 0.8rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  transition: border-color 0.15s, transform 0.15s;

  &:hover {
    border-color: rgba(245, 158, 11, 0.32);
    transform: translateY(-1px);
  }
`;

const SongTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.15rem;
`;

const StatusBtn = styled.button`
  font-family: monospace;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: ${p => p.$color};
  background: ${p => p.$bg};
  border: 1px solid ${p => p.$border};
  padding: 0.18rem 0.52rem;
  border-radius: 999px;
  cursor: pointer;
  transition: opacity 0.15s;

  &:hover {
    opacity: 0.85;
  }
`;

const SongActions = styled.div`
  display: flex;
  align-items: center;
  gap: 0.25rem;
`;

const MiniBtn = styled.button`
  background: transparent;
  border: none;
  color: ${p => p.$danger ? '#f87171' : '#64748b'};
  padding: 0.25rem;
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    background: rgba(255, 255, 255, 0.08);
    color: ${p => p.$danger ? '#fca5a5' : '#f8fafc'};
  }
`;

const TabAnchor = styled.a`
  color: #38bdf8;
  padding: 0.25rem;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;

  &:hover {
    background: rgba(56, 189, 248, 0.14);
  }
`;

const SongTitle = styled.div`
  font-size: 0.96rem;
  font-weight: 700;
  color: #f8fafc;
`;

const SongArtist = styled.div`
  font-size: 0.8rem;
  color: #94a3b8;
`;

const TagsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.25rem;
`;

const MetaTag = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  font-family: monospace;
  font-size: 0.68rem;
  font-weight: 600;
  padding: 0.16rem 0.48rem;
  border-radius: 6px;
  color: ${p => p.$warm ? '#fbbf24' : '#cbd5e1'};
  background: ${p => p.$warm ? 'rgba(245, 158, 11, 0.12)' : 'rgba(148, 163, 184, 0.12)'};
  border: 1px solid ${p => p.$warm ? 'rgba(245, 158, 11, 0.25)' : 'rgba(148, 163, 184, 0.18)'};
`;

const SongNotes = styled.p`
  margin: 0.3rem 0 0;
  font-size: 0.78rem;
  color: #94a3b8;
  line-height: 1.45;
  padding-top: 0.3rem;
  border-top: 1px solid rgba(148, 163, 184, 0.08);
  white-space: pre-wrap;
`;

const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 10000;
  background: rgba(2, 6, 23, 0.74);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
`;

const ModalBox = styled.div`
  width: 100%;
  max-width: 520px;
  background: #0f172a;
  border: 1px solid rgba(245, 158, 11, 0.28);
  border-radius: 16px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
  max-height: calc(100dvh - 2rem);
  overflow-y: auto;
`;

const ModalHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.1rem 1.35rem;
  border-bottom: 1px solid rgba(148, 163, 184, 0.12);
`;

const ModalTitle = styled.h3`
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-family: 'Unbounded', sans-serif;
  font-size: 1.02rem;
  color: #ffffff;
`;

const CloseBtn = styled.button`
  background: transparent;
  border: none;
  color: #64748b;
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 6px;
  display: flex;
  &:hover { color: #ffffff; background: rgba(255, 255, 255, 0.08); }
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.35rem;
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.85rem;

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
  }
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
`;

const Label = styled.label`
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #94a3b8;
`;

const Input = styled.input`
  background: rgba(2, 6, 23, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.18);
  color: #ffffff;
  padding: 0.65rem 0.85rem;
  border-radius: 9px;
  font-size: 0.9rem;
  font-family: inherit;

  &:focus {
    outline: none;
    border-color: #f59e0b;
  }
`;

const Select = styled.select`
  background: rgba(2, 6, 23, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.18);
  color: #ffffff;
  padding: 0.65rem 0.85rem;
  border-radius: 9px;
  font-size: 0.9rem;

  &:focus {
    outline: none;
    border-color: #f59e0b;
  }

  option {
    background: #0f172a;
  }
`;

const Textarea = styled.textarea`
  background: rgba(2, 6, 23, 0.6);
  border: 1px solid rgba(148, 163, 184, 0.18);
  color: #ffffff;
  padding: 0.65rem 0.85rem;
  border-radius: 9px;
  font-size: 0.88rem;
  font-family: inherit;
  resize: vertical;

  &:focus {
    outline: none;
    border-color: #f59e0b;
  }
`;

const ColorPickerRow = styled.div`
  display: flex;
  gap: 0.6rem;
  padding-top: 0.2rem;
`;

const ColorSwatch = styled.button`
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: ${p => p.$color};
  border: 2px solid ${p => p.$active ? '#ffffff' : 'transparent'};
  box-shadow: ${p => p.$active ? `0 0 12px ${p.$color}` : 'none'};
  cursor: pointer;
  transition: transform 0.15s;

  &:hover {
    transform: scale(1.1);
  }
`;

const ErrorNotice = styled.div`
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(248, 113, 113, 0.3);
  color: #fca5a5;
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  font-size: 0.82rem;
`;

const ModalFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  padding-top: 0.35rem;
`;

export default RepertoirePage;
