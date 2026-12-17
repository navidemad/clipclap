export function filmTitle(data: () => { title: string; problem: boolean; running: boolean }) {
  // L'onglet du studio est souvent en arrière-plan pendant une production : son titre dit s'il faut revenir
  $effect(() => {
    const { title: t, problem, running } = data();
    document.title = !t ? 'ClipClap' : problem && !running ? `À régler · ${t}` : running ? `En cours · ${t}` : t;
    return () => {
      document.title = 'ClipClap';
    };
  });
}
