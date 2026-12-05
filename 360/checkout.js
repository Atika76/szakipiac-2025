/* One checkout identity per signed-in user and product, retained after ambiguous failures. */
(function(){'use strict';const memory=new Map();const key=(user,product)=>'sp360-checkout:'+user+':'+product;
 function request(user,product){const k=key(user,product);let value=memory.get(k);try{value=sessionStorage.getItem(k)||value}catch{}if(!value)value=crypto.randomUUID();memory.set(k,value);try{sessionStorage.setItem(k,value)}catch{}return value}
 function clear(user,product){const k=key(user,product);memory.delete(k);try{sessionStorage.removeItem(k)}catch{}}
 window.SP360_CHECKOUT={request,clear};
})();
