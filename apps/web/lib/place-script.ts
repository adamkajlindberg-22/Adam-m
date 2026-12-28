export const PLACE_KEY = "ljuset.place";

/** Changing language loads a new document. This puts the visitor back where they were on the page, before it is painted. */
export const placeScript = `(function(){try{var y=sessionStorage.getItem("${PLACE_KEY}");if(y){sessionStorage.removeItem("${PLACE_KEY}");scrollTo({top:+y,behavior:"instant"})}}catch(e){}})()`;
