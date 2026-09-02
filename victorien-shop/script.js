/* ==========================================================
   Victorien — Bijoux & Chaussures
   Script principal (vanilla JS, sans dépendance)
   ========================================================== */

document.addEventListener('DOMContentLoaded', function () {

  /* ---------- Menu mobile ---------- */
  var hamburger = document.getElementById('hamburger');
  var mobileMenu = document.getElementById('mobileMenu');

  if (hamburger && mobileMenu) {
    hamburger.addEventListener('click', function () {
      var open = mobileMenu.classList.toggle('open');
      hamburger.classList.toggle('open', open);
      hamburger.setAttribute('aria-expanded', open);
    });

    mobileMenu.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        mobileMenu.classList.remove('open');
        hamburger.classList.remove('open');
        hamburger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* ---------- Boutons WhatsApp (placeholder de démo) ---------- */
  var toast = document.getElementById('toast');
  var toastTimer;

  document.querySelectorAll('[data-wa]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      // Remplacer href="#" par le vrai lien WhatsApp, par ex :
      // https://wa.me/2376XXXXXXXX
      if (toast) {
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
          toast.classList.remove('show');
        }, 2600);
      }
    });
  });

  /* ---------- Lecture vidéo ---------- */
  var video = document.getElementById('productVideo');
  var playBtn = document.getElementById('playBtn');
  var videoFrame = document.getElementById('videoFrame');

  if (video && playBtn && videoFrame) {
    playBtn.addEventListener('click', function () {
      video.play();
      videoFrame.classList.add('playing');
      video.setAttribute('controls', '');
    });

    video.addEventListener('pause', function () {
      videoFrame.classList.remove('playing');
      video.removeAttribute('controls');
    });

    video.addEventListener('ended', function () {
      videoFrame.classList.remove('playing');
      video.removeAttribute('controls');
    });
  }

  /* ---------- Animations au scroll ---------- */
  var revealEls = document.querySelectorAll('.reveal');

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });

    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    // Navigateur trop ancien : on affiche tout directement
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }

  /* ---------- Bouton retour en haut ---------- */
  var backToTop = document.getElementById('backToTop');

  if (backToTop) {
    window.addEventListener('scroll', function () {
      if (window.scrollY > 480) {
        backToTop.classList.add('show');
      } else {
        backToTop.classList.remove('show');
      }
    });

    backToTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

});
