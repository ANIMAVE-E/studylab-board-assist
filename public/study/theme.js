// Settle the theme before first paint.
    (function () {
      var t = null;
      try { t = localStorage.getItem('studylab:theme'); } catch (e) {}
      if (t !== 'dark' && t !== 'light') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = t;
      // Settings > AMOLED black (studylab:amoled, JSON "on" or "off"): true black in dark mode only (tokens.css)
      var a = null; try { a = JSON.parse(localStorage.getItem('studylab:amoled')); } catch (e) {}
      if (a === 'on') document.documentElement.classList.add('amoled');
      var tc = document.querySelector('meta[name=theme-color]'); // the login page has none
      if (t === 'dark' && tc) tc.content = '#000000'; // night mode is pure AMOLED black
      // Settings > Reduced motion (studylab:motion, JSON "reduce" or "auto")
      var m = null; try { m = JSON.parse(localStorage.getItem('studylab:motion')); } catch (e) {}
      if (m === 'reduce') document.documentElement.classList.add('reduce-motion');
    })();
