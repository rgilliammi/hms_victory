import sys; from PIL import Image
out,*F=sys.argv[1:]; o=Image.new('RGB',(2000,562*((len(F)+1)//2)))
for i,f in enumerate(F): o.paste(Image.open(f).convert('RGB').resize((1000,562)),((i%2)*1000,(i//2)*562))
o.save(out)
