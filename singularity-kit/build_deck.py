from pptx import Presentation
from pptx.util import Emu, Pt, Inches
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
NAVY=RGBColor(0x0B,0x1A,0x33);BLUE=RGBColor(0x1C,0x37,0x62);GOLD=RGBColor(0xC8,0xA1,0x5A)
DGOLD=RGBColor(0x96,0x74,0x2F);GREY=RGBColor(0xC9,0xD1,0xDE);WHITE=RGBColor(255,255,255)
F='Segoe UI';FB='Segoe UI Semibold'
p=Presentation();p.slide_width=Emu(12192000);p.slide_height=Emu(6858000)
W,H=13.333,7.5
NOTE="Оценки основаны на опыте внедрений наших технологических партнёров и уточняются по итогам пилотного проекта."
def bg(s):
    f=s.background.fill;f.solid();f.fore_color.rgb=NAVY
def tx(s,x,y,w,h,t,size=18,color=WHITE,bold=False,align=PP_ALIGN.LEFT,anchor=MSO_ANCHOR.TOP,font=None):
    b=s.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h));tf=b.text_frame;tf.word_wrap=True;tf.vertical_anchor=anchor
    tf.margin_left=tf.margin_right=tf.margin_top=tf.margin_bottom=0
    lines=t if isinstance(t,list) else [t]
    for i,l in enumerate(lines):
        para=tf.paragraphs[0] if i==0 else tf.add_paragraph();para.alignment=align;para.space_after=Pt(4)
        r=para.add_run();r.text=l;r.font.size=Pt(size);r.font.color.rgb=color;r.font.name=font or (FB if bold else F)
    return b
def rect(s,x,y,w,h,color,shape=MSO_SHAPE.RECTANGLE):
    r=s.shapes.add_shape(shape,Inches(x),Inches(y),Inches(w),Inches(h));r.fill.solid();r.fill.fore_color.rgb=color;r.line.fill.background()
    if shape==MSO_SHAPE.ROUNDED_RECTANGLE: r.adjustments[0]=0.06
    return r
def slide(title,kicker=None,note=False,n=None):
    s=p.slides.add_slide(p.slide_layouts[6]);bg(s)
    if kicker: tx(s,0.7,0.5,10,0.3,kicker.upper(),12,GOLD,True)
    tx(s,0.7,0.85,11.9,1.2,title,32,WHITE,True)
    if note: tx(s,0.7,6.85,11,0.3,NOTE,10,GREY)
    if n: tx(s,12.1,6.85,0.6,0.3,str(n),10,GREY,align=PP_ALIGN.RIGHT)
    return s
# 1 cover
s=p.slides.add_slide(p.slide_layouts[6]);bg(s)
s.shapes.add_picture('assets/waves_fade.png',0,Inches(4.7),Inches(W),Inches(H-4.7))
s.shapes.add_picture('assets/logo.png',Inches(0.55),Inches(0.35),Inches(4.6))
tx(s,0.7,1.9,10,0.3,"ГОСУДАРСТВЕННЫЙ СЕКТОР И КРУПНЫЙ БИЗНЕС",13,GOLD,True)
tx(s,0.7,2.3,11,1.9,["ИИ, который экономит","время и деньги"],50,WHITE,True)
tx(s,0.7,4.35,9,0.9,"Проверяем документы и закупки, помогаем контролировать доходы бюджета, сокращаем потери на производстве.",18,GREY)
# 2
s=slide("Проверка одного документа занимает дни, а потери на производстве находят поздно","Где уходит время",True,2)
items=[("2-3 рабочих дня","юрист проверяет проект нормативного акта вручную"),("После жалоб","спорные условия закупки выявляются, когда торги уже объявлены"),("На складе","брак находят там, а не на производственной линии")]
for i,(a,b) in enumerate(items):
    x=0.7+i*4.05;rect(s,x,2.7,3.75,3.3,BLUE,MSO_SHAPE.ROUNDED_RECTANGLE);rect(s,x,2.7,3.75,0.06,GOLD)
    tx(s,x+0.3,3.1,3.2,0.9,a,26,WHITE,True);tx(s,x+0.3,4.3,3.2,1.5,b,15,GREY)
# 3
s=slide("Мы работаем в трёх направлениях","Направления",True,3)
dirs=[("01","Документы и закупки",["Проекты нормативных актов","Закупочная документация","Перевод переговоров и видео"]),("02","Государственный контроль",["Налоговое администрирование","Таможенный контроль","Государственное имущество","Реклама и конкуренция"]),("03","Производство и энергетика",["Потери электроэнергии","Качество продукции","Промышленная безопасность"])]
for i,(n,t,l) in enumerate(dirs):
    x=0.7+i*4.05;rect(s,x,2.3,3.75,4.1,BLUE,MSO_SHAPE.ROUNDED_RECTANGLE)
    tx(s,x+0.3,2.55,1,0.4,n,16,GOLD,True);tx(s,x+0.3,3.0,3.2,0.9,t,21,WHITE,True);tx(s,x+0.3,4.1,3.2,2.2,l,14,GREY)
# 4
s=slide("Сроки проверок сокращаются с дней до минут","Результаты",True,4)
st=[("2 мин","на первичную проверку проекта нормативного акта вместо 2-3 рабочих дней"),("в 5 раз","быстрее проверка закупочной документации до объявления торгов"),("40+","языков синхронного перевода, задержка до 3 секунд"),("4-8","недель от постановки задачи до результата пилотного проекта")]
for i,(a,b) in enumerate(st):
    x=0.7+i*3.05;rect(s,x,2.7,2.85,0.05,GOLD);tx(s,x,2.95,2.85,1,a,40,WHITE,True);tx(s,x,4.15,2.75,2,b,14,GREY)
# 5
s=slide("Система готовит обоснование, решение принимает человек","Контроль человека",True,5)
pts=[("Юрист","получает заключение с перечнем противоречий и ссылками на статьи"),("Должностное лицо","видит причину каждого вывода и принимает решение"),("Журнал","все действия системы фиксируются")]
for i,(a,b) in enumerate(pts):
    y=2.5+i*1.35;rect(s,0.7,y,0.08,1.0,GOLD);tx(s,1.05,y,3.4,1,a,22,WHITE,True,anchor=MSO_ANCHOR.MIDDLE);tx(s,4.6,y,7.9,1,b,17,GREY,anchor=MSO_ANCHOR.MIDDLE)
# 6
s=slide("Данные остаются внутри организации","Безопасность",True,6)
tx(s,0.7,2.4,5,2,"100%",96,GOLD,True);tx(s,0.7,4.5,5,1,"данных не покидают организацию",18,GREY)
tx(s,6.4,2.5,6.2,3.5,["Подключается к учётным системам, документообороту и электронному архиву.","Типовое решение подключается за 1 день.","Пилотный проект под вашу задачу занимает 4-8 недель."],18,WHITE)
# 7
s=slide("Синхронный перевод доступен более чем на 40 языках","Перевод",True,7)
tx(s,0.7,2.4,4,1.6,"40+",80,GOLD,True);tx(s,0.7,4.2,4,1,"языков, задержка не более 3 секунд",16,GREY)
tx(s,5.4,2.5,3.3,3,["Синхронный перевод","На переговорах, форумах и видеоконференциях. Участники слышат перевод голосом выступающего."],16,WHITE)
tx(s,9.2,2.5,3.5,3,["Перевод видеоматериалов","Обращения руководства и обучающие курсы на других языках голосом самого выступающего."],16,WHITE)
# 8
s=slide("Результат пилотного проекта виден через 5-10 недель","Порядок внедрения",True,8)
ph=[("Обследование","Задача, данные, требования безопасности","1-2 недели"),("Пилотный проект","Работа на одном участке, оценка результата","4-8 недель"),("Внедрение","Масштабирование, обучение, сопровождение","2-3 месяца")]
for i,(a,b,c) in enumerate(ph):
    x=0.7+i*4.05;rect(s,x,2.7,3.75,3.0,BLUE,MSO_SHAPE.ROUNDED_RECTANGLE)
    tx(s,x+0.3,2.95,3.2,0.4,c,15,GOLD,True);tx(s,x+0.3,3.5,3.2,0.7,a,22,WHITE,True);tx(s,x+0.3,4.4,3.2,1.2,b,14,GREY)
# 9
s=p.slides.add_slide(p.slide_layouts[6]);bg(s)
s.shapes.add_picture('assets/waves_fade.png',0,Inches(4.7),Inches(W),Inches(H-4.7))
tx(s,0.7,0.7,6,0.3,"СЛЕДУЮЩИЙ ШАГ",12,GOLD,True)
tx(s,0.7,1.2,11,1.8,["Выберем одну задачу","и покажем результат"],44,WHITE,True)
for i,(a,b) in enumerate([("01 Встреча","Выбираем задачу с самым быстрым эффектом"),("02 Обследование","Данные и требования безопасности"),("03 Пилотный проект","Результат по согласованным показателям")]):
    x=0.7+i*4.05;tx(s,x,3.4,3.7,0.5,a,18,GOLD,True);tx(s,x,3.95,3.5,1,b,15,GREY)
tx(s,0.7,6.55,8,0.4,"[сайт] · [почта] · [телефон]",16,WHITE,True)
tx(s,0.7,6.95,11,0.3,NOTE,10,GREY)
p.save('deck.pptx')
