const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
const $ = (s) => document.querySelector(s)
const app = $('#app')
const hariIni = () => new Date().toLocaleDateString('sv-SE') // YYYY-MM-DD, zona waktu lokal
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const opsi = (arr, pilih) => arr.map((v) => `<option ${v === pilih ? 'selected' : ''}>${esc(v)}</option>`).join('')

// ---------- Ekspor CSV (bisa dibuka di Excel) ----------
function unduh(nama, rows) {
  if (!rows.length) return alert('Tidak ada data untuk diekspor.')
  const kunci = Object.keys(rows[0])
  const sel = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const isi = [kunci.join(','), ...rows.map((r) => kunci.map((k) => sel(r[k])).join(','))].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + isi], { type: 'text/csv;charset=utf-8;' }))
  a.download = nama
  a.click()
}

// ---------- Mulai: cek login dan peran ----------
async function mulai() {
  const { data: { session } } = await db.auth.getSession()
  if (!session) return tampilLogin()
  const { data: p } = await db.from('profiles').select('role').eq('id', session.user.id).single()
  p?.role === 'guru' ? tampilGuru() : tampilSiswa()
}

function rangka(nav) {
  app.innerHTML = `<header class="bar"><strong>Pegangan Guru</strong>
    <nav>${nav}<button id="keluar" class="sec">Keluar</button></nav></header><main class="wrap" id="isi"></main>`
  $('#keluar').onclick = async () => { await db.auth.signOut(); mulai() }
  return $('#isi')
}

// ---------- Login ----------
function tampilLogin() {
  app.innerHTML = `<form id="f" class="card login"><h2>Pegangan Guru</h2>
    <input id="email" type="email" placeholder="Email" required>
    <input id="pw" type="password" placeholder="Kata sandi (min. 6 karakter)" minlength="6" required>
    <button>Masuk</button>
    <button type="button" id="daftar" class="sec">Daftar (siswa)</button>
    <p class="msg" id="msg"></p></form>`
  const kirim = async (daftar) => {
    const cred = { email: $('#email').value, password: $('#pw').value }
    const { data, error } = daftar ? await db.auth.signUp(cred) : await db.auth.signInWithPassword(cred)
    if (error) return ($('#msg').textContent = error.message)
    if (data.session) mulai()
    else $('#msg').textContent = 'Akun dibuat. Silakan masuk.'
  }
  $('#f').onsubmit = (e) => { e.preventDefault(); kirim(false) }
  $('#daftar').onclick = () => $('#f').reportValidity() && kirim(true)
}

// ---------- Halaman guru ----------
const TAB = { siswa: viewSiswa, hadir: viewHadir, nilai: viewNilai }
const NAMA_TAB = { siswa: 'Siswa', hadir: 'Kehadiran', nilai: 'Nilai' }

function tampilGuru(tab = 'siswa') {
  const nav = Object.keys(TAB).map((k) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${NAMA_TAB[k]}</button>`).join('')
  const el = rangka(nav)
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tampilGuru(b.dataset.tab)))
  TAB[tab](el)
}

// Kelola data siswa (tambah, lihat, ubah, hapus)
async function viewSiswa(el) {
  const { data = [] } = await db.from('students').select('*').order('kelas').order('nama')
  el.innerHTML = `
    <div class="stats"><div><b>${data.length}</b>Total siswa</div>
      <div><b>${new Set(data.map((s) => s.kelas)).size}</b>Kelas</div>
      <div><b>${data.filter((s) => s.user_id).length}</b>Akun tertaut</div></div>
    <form id="f" class="card row">
      <input type="hidden" name="id">
      <input name="nis" placeholder="NIS" required>
      <input name="nama" placeholder="Nama" required>
      <input name="kelas" placeholder="Kelas (mis. VIII A)" required>
      <select name="jenis_kelamin"><option value="L">Laki-laki</option><option value="P">Perempuan</option></select>
      <input name="email" type="email" placeholder="Email siswa (untuk login)">
      <button>Simpan</button><button type="reset" class="sec">Batal</button>
    </form>
    <div class="card"><div class="row"><button id="csv" class="sec">Ekspor CSV</button></div>
      <div class="tbl" id="tabel"><table><tr><th>NIS</th><th>Nama</th><th>Kelas</th><th>JK</th><th></th></tr>
      ${data.map((s) => `<tr><td>${esc(s.nis)}</td><td>${esc(s.nama)}</td><td>${esc(s.kelas)}</td><td>${esc(s.jenis_kelamin)}</td>
        <td><button class="sec" data-ubah="${s.id}">Ubah</button> <button class="del" data-hapus="${s.id}">Hapus</button></td></tr>`).join('')}
      </table></div></div>`

  $('#f').onsubmit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    const id = f.id; delete f.id
    f.email = f.email || null
    const { error } = id ? await db.from('students').update(f).eq('id', id) : await db.from('students').insert(f)
    if (error) return alert(error.message)
    viewSiswa(el)
  }
  $('#csv').onclick = () => unduh('data-siswa.csv', data.map((s) => ({ NIS: s.nis, Nama: s.nama, Kelas: s.kelas, JK: s.jenis_kelamin, Email: s.email })))
  $('#tabel').onclick = async (e) => {
    const { ubah, hapus } = e.target.dataset
    if (ubah) {
      const s = data.find((x) => x.id === ubah)
      for (const k of ['id', 'nis', 'nama', 'kelas', 'jenis_kelamin', 'email']) $('#f').elements[k].value = s[k] ?? ''
      scrollTo(0, 0)
    }
    if (hapus && confirm('Hapus siswa ini? Kehadiran dan nilainya ikut terhapus.')) {
      await db.from('students').delete().eq('id', hapus)
      viewSiswa(el)
    }
  }
}

// Kehadiran per tanggal + rekap bulanan
async function viewHadir(el) {
  const { data: all = [] } = await db.from('students').select('id,nis,nama,kelas').order('nama')
  const kelas = [...new Set(all.map((s) => s.kelas))].sort()
  el.innerHTML = `
    <div class="card"><div class="row">
      <select id="k">${opsi(kelas)}</select><input id="t" type="date" value="${hariIni()}">
      <button id="simpan">Simpan</button><button id="csv" class="sec">Ekspor CSV</button></div>
      <p>H = Hadir, S = Sakit, I = Izin, A = Alpa</p><div id="daftar" class="tbl"></div></div>
    <div class="card"><div class="row"><input id="b" type="month" value="${hariIni().slice(0, 7)}">
      <button id="rekap">Rekap Bulanan</button><button id="csv2" class="sec">Ekspor Rekap</button></div>
      <div id="hasil" class="tbl"></div></div>`
  let sis = [], status = {}, rekap = []

  const muat = async () => {
    sis = all.filter((s) => s.kelas === $('#k').value)
    const { data: a } = sis.length
      ? await db.from('attendance').select('student_id,status').eq('tanggal', $('#t').value).in('student_id', sis.map((s) => s.id))
      : { data: [] }
    status = {}
    sis.forEach((s) => (status[s.id] = 'H'))
    ;(a || []).forEach((x) => (status[x.student_id] = x.status))
    $('#daftar').innerHTML = `<table><tr><th>NIS</th><th>Nama</th><th>Status</th></tr>${sis.map((s) =>
      `<tr><td>${esc(s.nis)}</td><td>${esc(s.nama)}</td><td><select data-id="${s.id}">${opsi(['H', 'S', 'I', 'A'], status[s.id])}</select></td></tr>`).join('')}</table>`
  }
  $('#k').onchange = $('#t').onchange = muat
  $('#daftar').onchange = (e) => (status[e.target.dataset.id] = e.target.value)
  $('#simpan').onclick = async () => {
    const rows = sis.map((s) => ({ student_id: s.id, tanggal: $('#t').value, status: status[s.id] }))
    const { error } = await db.from('attendance').upsert(rows, { onConflict: 'student_id,tanggal' })
    alert(error ? error.message : 'Kehadiran tersimpan.')
  }
  $('#csv').onclick = () => unduh(`kehadiran-${$('#k').value}-${$('#t').value}.csv`, sis.map((s) => ({ NIS: s.nis, Nama: s.nama, Tanggal: $('#t').value, Status: status[s.id] })))

  $('#rekap').onclick = async () => {
    const b = $('#b').value, [y, m] = b.split('-').map(Number)
    const akhir = `${b}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
    const { data } = sis.length
      ? await db.from('attendance').select('student_id,status').gte('tanggal', `${b}-01`).lte('tanggal', akhir).in('student_id', sis.map((s) => s.id))
      : { data: [] }
    rekap = sis.map((s) => {
      const r = { Nama: s.nama, H: 0, S: 0, I: 0, A: 0 }
      ;(data || []).filter((d) => d.student_id === s.id).forEach((d) => r[d.status]++)
      return r
    })
    $('#hasil').innerHTML = `<table><tr><th>Nama</th><th>H</th><th>S</th><th>I</th><th>A</th></tr>${rekap.map((r) =>
      `<tr><td>${esc(r.Nama)}</td><td>${r.H}</td><td>${r.S}</td><td>${r.I}</td><td>${r.A}</td></tr>`).join('')}</table>`
  }
  $('#csv2').onclick = () => unduh(`rekap-${$('#k').value}-${$('#b').value}.csv`, rekap)
  muat()
}

// Nilai tugas, ulangan, PTS, PAS, dan lainnya
async function viewNilai(el) {
  const { data: all = [] } = await db.from('students').select('id,nis,nama,kelas').order('nama')
  const kelas = [...new Set(all.map((s) => s.kelas))].sort()
  el.innerHTML = `
    <div class="card"><div class="row">
      <select id="k">${opsi(kelas)}</select><input id="komp" placeholder="Komponen (mis. Tugas 1)">
      <select id="j">${opsi(['Tugas', 'Ulangan', 'PTS', 'PAS', 'Lainnya'])}</select>
      <button id="simpan">Simpan Nilai</button></div><div id="input" class="tbl"></div></div>
    <div class="card"><div class="row"><h3 style="margin:0">Daftar Nilai</h3><button id="csv" class="sec">Ekspor CSV</button></div>
      <div id="daftar" class="tbl"></div></div>`
  let sis = [], nilai = []
  const nama = (id) => sis.find((s) => s.id === id)?.nama

  const muat = async () => {
    sis = all.filter((s) => s.kelas === $('#k').value)
    const { data } = sis.length ? await db.from('grades').select('*').in('student_id', sis.map((s) => s.id)) : { data: [] }
    nilai = data || []
    $('#input').innerHTML = `<table><tr><th>Nama</th><th>Nilai (0-100)</th></tr>${sis.map((s) =>
      `<tr><td>${esc(s.nama)}</td><td><input type="number" min="0" max="100" step="0.01" data-id="${s.id}"></td></tr>`).join('')}</table>`
    $('#daftar').innerHTML = `<table><tr><th>Nama</th><th>Komponen</th><th>Jenis</th><th>Nilai</th><th></th></tr>${nilai.map((n) =>
      `<tr><td>${esc(nama(n.student_id))}</td><td>${esc(n.komponen)}</td><td>${esc(n.jenis)}</td><td>${n.nilai}</td>
       <td><button class="del" data-hapus="${n.id}">Hapus</button></td></tr>`).join('')}</table>`
  }
  $('#k').onchange = muat
  $('#simpan').onclick = async () => {
    const komp = $('#komp').value.trim()
    if (!komp) return alert('Isi nama komponen, mis. Tugas 1.')
    const rows = [...document.querySelectorAll('#input input')].filter((i) => i.value !== '')
      .map((i) => ({ student_id: i.dataset.id, komponen: komp, jenis: $('#j').value, nilai: Number(i.value) }))
    if (!rows.length) return alert('Belum ada nilai yang diisi.')
    const { error } = await db.from('grades').upsert(rows, { onConflict: 'student_id,komponen' })
    if (error) return alert(error.message)
    muat()
  }
  $('#daftar').onclick = async (e) => {
    const id = e.target.dataset.hapus
    if (id && confirm('Hapus nilai ini?')) { await db.from('grades').delete().eq('id', id); muat() }
  }
  $('#csv').onclick = () => unduh(`nilai-${$('#k').value}.csv`, nilai.map((n) => ({ Nama: nama(n.student_id), Komponen: n.komponen, Jenis: n.jenis, Nilai: n.nilai })))
  muat()
}

// ---------- Halaman siswa (hanya baca; RLS membatasi ke data sendiri) ----------
async function tampilSiswa() {
  const el = rangka('')
  const { data: s } = await db.from('students').select('*').maybeSingle()
  if (!s) return (el.innerHTML = '<div class="card">Akun Anda belum ditautkan ke data siswa. Hubungi guru agar email Anda didaftarkan.</div>')
  const [a, g] = await Promise.all([
    db.from('attendance').select('tanggal,status').order('tanggal', { ascending: false }),
    db.from('grades').select('komponen,jenis,nilai').order('komponen'),
  ])
  const hadir = a.data || [], nilai = g.data || []
  const hitung = (st) => hadir.filter((h) => h.status === st).length
  const rata = nilai.length ? (nilai.reduce((t, n) => t + Number(n.nilai), 0) / nilai.length).toFixed(1) : '-'
  el.innerHTML = `
    <div class="card"><h2 style="margin:0">${esc(s.nama)}</h2>NIS ${esc(s.nis)} · Kelas ${esc(s.kelas)}</div>
    <div class="stats"><div><b>${hitung('H')}</b>Hadir</div><div><b>${hitung('S')}</b>Sakit</div>
      <div><b>${hitung('I')}</b>Izin</div><div><b>${hitung('A')}</b>Alpa</div><div><b>${rata}</b>Rata-rata nilai</div></div>
    <div class="card tbl"><h3>Nilai</h3><table><tr><th>Komponen</th><th>Jenis</th><th>Nilai</th></tr>
      ${nilai.map((n) => `<tr><td>${esc(n.komponen)}</td><td>${esc(n.jenis)}</td><td>${n.nilai}</td></tr>`).join('')}</table></div>
    <div class="card tbl"><h3>Riwayat Kehadiran</h3><table><tr><th>Tanggal</th><th>Status</th></tr>
      ${hadir.map((h) => `<tr><td>${esc(h.tanggal)}</td><td>${esc(h.status)}</td></tr>`).join('')}</table></div>`
}

mulai()
