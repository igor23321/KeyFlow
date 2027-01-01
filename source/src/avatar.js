const safePhoto=/^data:image\/(?:jpeg|webp|png);base64,[A-Za-z0-9+/]+={0,2}$/
export const avatarKey='keyflow.avatar.v1'
export function avatarSource(value){
  if(value==='male')return 'art/avatar-male.webp'
  return typeof value==='string'&&value.length<=480000&&safePhoto.test(value)?value:'art/avatar.webp'
}
export function centerCrop(width,height){
  const size=Math.min(width,height)
  return [(width-size)/2,(height-size)/2,size,size]
}
export function checkPhoto(file){
  if(!file?.size||!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type))
    throw new Error('Выберите фотографию в формате JPG, PNG, WebP, AVIF или HEIC.')
  if(file.size>15*1024*1024)throw new Error('Выберите фотографию размером до 15 МБ.')
}
export async function makePortrait(file){
  checkPhoto(file)
  const src=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=src
    try{await img.decode()}catch{throw new Error('Браузер не открыл это фото. Попробуйте JPG или PNG.')}
    const w=img.naturalWidth,h=img.naturalHeight
    if(!w||!h||w*h>64000000)throw new Error('Попробуйте фотографию меньшего разрешения.')
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=360
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new Error('Не удалось обработать фото.')
    ctx.fillStyle='#eff4f9'
    ctx.fillRect(0,0,360,360)
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(img,...centerCrop(w,h),0,0,360,360)
    const photo=canvas.toDataURL('image/jpeg',.9)
    if(avatarSource(photo)!==photo)throw new Error('Не удалось подготовить фото.')
    return photo
  }finally{URL.revokeObjectURL(src)}
}
