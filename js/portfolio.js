(function(){
'use strict';
var D=document,filters=D.querySelectorAll('[data-pf-filter]'),cards=D.querySelectorAll('[data-pf-category]'),empty=D.getElementById('pf-empty'),count=D.getElementById('pf-count'),en=D.documentElement.lang==='en';
filters.forEach(function(b){b.addEventListener('click',function(){var k=b.dataset.pfFilter,n=0;filters.forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});cards.forEach(function(x){x.hidden=k!=='all'&&x.dataset.pfCategory.split(' ').indexOf(k)===-1;if(!x.hidden)n++;});if(empty)empty.hidden=n!==0;if(count)count.textContent=n+' '+(en?(n===1?'project':'projects'):(n===1?'proyecto':'proyectos'));});});
D.querySelectorAll('.pf-image img').forEach(function(img){function failed(){img.hidden=true;var a=img.closest('a.pf-zoom');if(a){a.removeAttribute('href');a.setAttribute('aria-disabled','true');}}img.addEventListener('error',failed);if(img.complete&&!img.naturalWidth)failed();});
var dialog=D.getElementById('pf-lightbox');if(!dialog||typeof dialog.showModal!=='function')return;var full=dialog.querySelector('img'),last;
D.querySelectorAll('a.pf-zoom').forEach(function(a){a.addEventListener('click',function(e){if(!a.hasAttribute('href'))return;e.preventDefault();last=a;full.src=a.href;full.alt=a.querySelector('img').alt;dialog.showModal();});});
dialog.querySelector('.pf-close').addEventListener('click',function(){dialog.close();});dialog.addEventListener('click',function(e){if(e.target===dialog)dialog.close();});dialog.addEventListener('close',function(){full.removeAttribute('src');if(last)last.focus();});
})();